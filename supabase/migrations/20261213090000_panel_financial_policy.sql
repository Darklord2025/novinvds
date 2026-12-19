-- No account, tariff, deadline or consent is seeded. Only the trusted billing
-- service may enrol an account after review. Exposure is not a second wallet.
alter table public.panel_notifications add column if not exists event jsonb;
create unique index panel_event_key_v1 on public.panel_notifications(user_id,(event->>'eventId')) where event is not null;
create table public.panel_credit_policy_v1(
 user_id uuid primary key references auth.users(id), approval text not null check(length(trim(approval))>0),
 accepted_at timestamptz not null, auto_allocate boolean not null default false,
 restrict_after interval not null check(restrict_after>=interval '0'),
 lock_after interval not null check(lock_after>restrict_after),
 retention_days int not null check(retention_days>0), cap_toman bigint not null check(cap_toman>0),
 enabled boolean not null default false, review boolean not null default false
);
create table public.panel_debts_v1(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references panel_credit_policy_v1,
 service_id text not null references panel_inventory, invoice_id uuid unique references panel_invoices,
 resource_id text not null, kind text not null, starts timestamptz not null, ends timestamptz not null,
 due_at timestamptz not null, original bigint not null check(original>0), outstanding bigint not null check(outstanding between 0 and original),
 daily_rate bigint check(daily_rate>0), currency text not null default 'TOMAN' check(currency='TOMAN'), fx_reference text,
 evidence text unique not null check(length(trim(evidence))>0), warning_at timestamptz, warning_ref text,
 final_at timestamptz, final_ref text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(ends>starts and due_at>=ends), unique(user_id,service_id,resource_id,kind,starts)
);
create table public.panel_debt_events_v1(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users,
 debt_id uuid references panel_debts_v1,kind text not null,amount bigint not null,reference text not null,
 ledger_id uuid unique references panel_ledger,at timestamptz not null default now(),unique(user_id,debt_id,reference)
);
alter table panel_credit_policy_v1 enable row level security;
alter table panel_debts_v1 enable row level security;
alter table panel_debt_events_v1 enable row level security;
revoke all on panel_credit_policy_v1,panel_debts_v1,panel_debt_events_v1 from public,anon,authenticated,service_role;
grant select on panel_credit_policy_v1,panel_debts_v1,panel_debt_events_v1 to service_role;
create function public.panel_credit_state_v1(p_user uuid) returns jsonb language sql stable set search_path=public,pg_temp as $$
 with d as (select *, now()-due_at as delay from panel_debts_v1 where user_id=p_user and outstanding>0),
 a as (select coalesce(sum(outstanding),0) debt,coalesce(sum(outstanding) filter(where delay>interval '0'),0) overdue,
 panel_wallet_available_v1(p_user,'credit') available from d),
 s as (select a.*,case when debt=0 then 'NORMAL'
 when exists(select from d join panel_credit_policy_v1 p using(user_id) where p.enabled and delay>=p.lock_after
 and d.final_ref<>'' and d.final_at>=d.due_at+p.restrict_after and d.final_at<d.due_at+p.lock_after
 and d.warning_ref<>'' and d.warning_at<=d.due_at and d.warning_at<d.final_at) then 'FINANCIAL_LOCKED'
 when exists(select from d join panel_credit_policy_v1 p using(user_id) where p.enabled and delay>=p.restrict_after
 and d.warning_ref<>'' and d.warning_at<=d.due_at) then 'RESTRICTED'
 when exists(select from panel_credit_policy_v1 where user_id=p_user and review) then 'UNDER_REVIEW'
 when overdue>0 then 'OVERDUE' else 'PAYMENT_WARNING' end status from a)
 select jsonb_build_object('status',status,'restricted',status in ('RESTRICTED','FINANCIAL_LOCKED'),
 'available',available,'net',available-debt,'debt',debt,'overdue',overdue,'needed',greatest(0,debt-available)) from s;
$$;
create function public.panel_debt_audit_v1(p_user uuid,p_debt uuid,p_kind text,p_amount bigint,p_ref text,p_ledger uuid default null)
 returns void language plpgsql set search_path=public,pg_temp as $$
declare eid uuid; label jsonb;
begin
 insert into panel_debt_events_v1(user_id,debt_id,kind,amount,reference,ledger_id) values(p_user,p_debt,p_kind,p_amount,p_ref,p_ledger) returning id into eid;
 label:=case p_kind when 'opened' then '{"fa":"بدهی جدید ثبت شد","en":"Debt recorded"}'
 when 'paid' then '{"fa":"بدهی تسویه شد","en":"Debt settled"}'
 when 'partial' then '{"fa":"بخشی از بدهی تسویه شد","en":"Partial debt payment"}'
 when 'due' then '{"fa":"برای پرداخت بدهی، سررسید را بررسی کنید","en":"Review your debt payment deadline"}'
 when 'overdue' then '{"fa":"مهلت پرداخت بدهی پایان یافت","en":"Debt payment overdue"}'
 when 'restricted' then '{"fa":"سفارش‌های هزینه‌دار محدود شدند","en":"New paid orders restricted"}'
 when 'locked' then '{"fa":"قفل مالی حساب فعال شد","en":"Financial lock in effect"}'
 when 'unlocked' then '{"fa":"محدودیت مالی برداشته شد","en":"Financial restriction lifted"}'
 else '{"fa":"وضعیت مالی تغییر کرد","en":"Financial status updated"}' end;
 insert into panel_notifications(user_id,title,body,important,event) values(p_user,label,label,true,jsonb_build_object(
 'eventId',eid,'userId',p_user,'accountId',p_user,'resourceId',p_debt,'operationId',eid,'eventType','debt','status',p_kind,
 'timestamp',now(),'severity',case when p_kind in ('opened','locked','restricted','due','overdue') then 'warning' else 'success' end,'messageKey','debt.'||p_kind,'correlationId',p_debt));
end $$;
create function public.panel_debt_guard_v1() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare p panel_credit_policy_v1;
begin
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
 select * into strict p from panel_credit_policy_v1 where user_id=new.user_id and enabled and accepted_at<=now() for update;
 if new.outstanding<>new.original or new.ends>now() or new.starts<p.accepted_at or
 not exists(select from panel_inventory where id=new.service_id and user_id=new.user_id)
 or (new.invoice_id is not null and not exists(select from panel_invoices where id=new.invoice_id and user_id=new.user_id and data->>'status' in ('Unpaid','Overdue') and data->>'debtOnly'='true' and settled_toman=0 and (data->>'debtToman')::bigint=new.original))
 or exists(select from panel_debts_v1 where user_id=new.user_id and service_id=new.service_id and resource_id=new.resource_id and
 kind=new.kind and starts<new.ends and ends>new.starts)
 or new.original+(select coalesce(sum(outstanding),0) from panel_debts_v1 where user_id=new.user_id)>p.cap_toman
 then raise exception 'Unverified, overlapping or over-limit debt'; end if;
 return new;
end $$;
create trigger debt_check before insert on panel_debts_v1 for each row execute function panel_debt_guard_v1();
create function public.panel_debt_opened_v1() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin perform panel_debt_audit_v1(new.user_id,new.id,'opened',new.original,new.evidence);return new;end $$;
create trigger debt_opened after insert on panel_debts_v1 for each row execute function panel_debt_opened_v1();
create function public.panel_allocate_debt_v1(p_user uuid,p_reference uuid,p_max bigint,p_auto boolean,p_debt uuid default null)
 returns bigint language plpgsql security definer set search_path=public,pg_temp as $$
declare d panel_debts_v1; paid bigint:=0; part bigint; avail bigint; l uuid; ref text; locked boolean;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 if p_max is null or p_max<=0 or p_reference is null or p_auto is null then raise exception 'Invalid allocation';end if;
 ref:=(case when p_auto then 'funding:' else 'manual:' end)||p_reference;
 if not exists(select from panel_credit_policy_v1 where user_id=p_user and enabled and accepted_at<=now() and (not p_auto or auto_allocate))
 or exists(select from panel_debt_events_v1 where user_id=p_user and reference=ref) then return 0;end if;
 if p_auto and (p_debt is not null or exists(select from panel_credit_policy_v1 where user_id=p_user and review)) then return 0;end if;
 if p_auto and not exists(select from panel_ledger where id=p_reference and user_id=p_user and amount_toman=p_max and category='deposit' and status='confirmed' and wallet_kind='credit' and trim(provider_reference)<>'') then return 0;end if;
 if not p_auto and not exists(select from panel_debts_v1 where user_id=p_user and id=p_debt) then raise exception 'Debt unavailable';end if;
 avail:=least(p_max,panel_wallet_available_v1(p_user,'credit'));
 locked:=(panel_credit_state_v1(p_user)->>'restricted')::boolean;
 for d in select * from panel_debts_v1 where user_id=p_user and outstanding>0 and (p_debt is null or id=p_debt) order by due_at,id for update loop
  exit when avail<=0;
  if d.invoice_id is not null then
   perform 1 from panel_invoices where id=d.invoice_id and user_id=p_user and data->>'debtOnly'='true' and data->>'status' in ('Unpaid','Overdue') and settled_toman=d.original-d.outstanding for update;
   if not found then continue;end if;
  end if;
  part:=least(d.outstanding,avail);
  insert into panel_ledger(user_id,category,description,amount_toman,status,provider_reference) values
    (p_user,'debt','Debt settlement '||d.id,-part,'confirmed','debt:'||d.id||':'||ref) returning id into l;
  update panel_debts_v1 set outstanding=outstanding-part,updated_at=now() where id=d.id;
  if d.invoice_id is not null then update panel_invoices set settled_toman=settled_toman+part,
   data=case when d.outstanding=part then data||'{"status":"Paid"}'::jsonb else data end where id=d.invoice_id;end if;
  perform panel_debt_audit_v1(p_user,d.id,case when d.outstanding=part then 'paid' else 'partial' end,part,ref,l);
  paid:=paid+part; avail:=avail-part;
  if locked and not (panel_credit_state_v1(p_user)->>'restricted')::boolean then
   perform panel_debt_audit_v1(p_user,d.id,'unlocked',0,'unlock:'||ref);locked:=false;
  end if;
 end loop;
 return paid;
end $$;
create function public.panel_deposit_allocation_v1() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.status='confirmed' and new.category='deposit' and new.wallet_kind='credit' and new.amount_toman>0 and new.provider_reference is not null
 and (tg_op='INSERT' or old.status='pending') and exists(select from panel_credit_policy_v1 where user_id=new.user_id and enabled and auto_allocate) then
  perform panel_allocate_debt_v1(new.user_id,new.id,new.amount_toman,true);
 end if;
 return new;
end $$;
create trigger allocate_confirmed_deposit after insert or update of status on panel_ledger for each row execute function panel_deposit_allocation_v1();
create function public.panel_restrict_spend_v1() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.kind in ('device-operation','ip-operation','recovery-operation') and new.status in ('pending','processing') and
  (coalesce((new.data->>'heldToman')::bigint,0)>0 or new.data->>'operation'='start')
  and (panel_credit_state_v1(new.user_id)->>'restricted')::boolean then raise exception 'Financial restriction';end if;
 return new;
end $$;
create trigger enforce_financial_restriction before insert or update of status on panel_requests for each row execute function panel_restrict_spend_v1();
revoke all on function panel_credit_state_v1(uuid),panel_allocate_debt_v1(uuid,uuid,bigint,boolean,uuid),panel_debt_audit_v1(uuid,uuid,text,bigint,text,uuid),panel_debt_guard_v1(),panel_debt_opened_v1(),panel_deposit_allocation_v1(),panel_restrict_spend_v1() from public,anon,authenticated;
grant execute on function panel_credit_state_v1(uuid),panel_allocate_debt_v1(uuid,uuid,bigint,boolean,uuid) to service_role;

-- Only a separately approved integration can supply verified retention evidence.
-- No price, retention contract, suspension or provider call is enabled here.
create table public.panel_retention_terms_v1(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references panel_credit_policy_v1,
 service_id text not null references panel_inventory,resource_id text not null check(trim(resource_id)<>''),
 kind text not null check(kind in ('ip','disk','storage','backup','snapshot','reservation','compute')),
 tariff_ref text not null check(trim(tariff_ref)<>''),policy_ref text not null,
 daily_toman bigint not null check(daily_toman>0),fx_reference text,
 accepted_at timestamptz not null,stopped_at timestamptz not null,until_at timestamptz not null,
 released_at timestamptz,compute_disclosed_at timestamptz,grace interval not null check(grace>=interval '0'),
 rounding text not null check(rounding='UTC_PRORATED_HALF_UP'),
 check(accepted_at<=stopped_at and until_at>stopped_at),
 check(kind<>'compute' or (compute_disclosed_at is not null and compute_disclosed_at<stopped_at))
);
create table public.panel_retention_meter_v1(
 id uuid primary key default gen_random_uuid(),term_id uuid not null references panel_retention_terms_v1,
 provider_ref text unique not null check(trim(provider_ref)<>''),starts timestamptz not null,ends timestamptz not null,
 verified_at timestamptz not null,retained boolean not null,stopped boolean not null,
 debt_id uuid unique references panel_debts_v1,unique(term_id,starts),
 check(starts<ends and ends<=verified_at and date_trunc('day',starts at time zone 'UTC')=date_trunc('day',(ends-interval '1 microsecond') at time zone 'UTC'))
);
alter table panel_retention_terms_v1 enable row level security;
alter table panel_retention_meter_v1 enable row level security;
revoke all on panel_retention_terms_v1,panel_retention_meter_v1 from public,anon,authenticated,service_role;

create function public.panel_record_retention_v1(p_meter uuid) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare m panel_retention_meter_v1;t panel_retention_terms_v1;cost bigint;d uuid;
begin
 select * into strict m from panel_retention_meter_v1 where id=p_meter for update;
 if m.debt_id is not null then return m.debt_id;end if;
 select * into strict t from panel_retention_terms_v1 where id=m.term_id for update;
 perform pg_advisory_xact_lock(hashtextextended(t.user_id::text,0));
 if not m.retained or not m.stopped or m.verified_at>now() or m.starts<t.stopped_at or
 m.ends>least(t.until_at,t.released_at) or not exists(select from panel_credit_policy_v1 p
 where p.user_id=t.user_id and p.enabled and not p.review and p.approval=t.policy_ref
 and t.accepted_at>=p.accepted_at and m.ends<=t.stopped_at+(p.retention_days*interval '24 hours')) then
  raise exception 'Retention not authorised';end if;
 cost:=round(t.daily_toman::numeric*extract(epoch from m.ends-m.starts)/86400);
 if cost<=0 then return null;end if;
 insert into panel_debts_v1(user_id,service_id,resource_id,kind,starts,ends,due_at,original,outstanding,daily_rate,fx_reference,evidence)
 values(t.user_id,t.service_id,t.resource_id,t.kind,m.starts,m.ends,m.ends+t.grace,cost,cost,t.daily_toman,t.fx_reference,'meter:'||m.id) returning id into d;
 update panel_retention_meter_v1 set debt_id=d where id=m.id;
 return d;
end $$;
revoke all on function panel_record_retention_v1(uuid) from public,anon,authenticated;
grant execute on function panel_record_retention_v1(uuid) to service_role;

-- A review request cannot start a server, change its status or debit credit.
create unique index panel_one_resume_review_v1 on panel_requests(user_id,(data->>'serviceId'))
 where kind='reactivation-review-v1' and status in ('pending','processing');
create function public.panel_request_resume_v1(p_user uuid,p_service text) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 select id into rid from panel_requests where user_id=p_user and kind='reactivation-review-v1' and data->>'serviceId'=p_service and status in ('pending','processing');
 if found then return rid;end if;
 if not exists(select from panel_inventory i join panel_credit_policy_v1 p on p.user_id=i.user_id
 where i.user_id=p_user and i.id=p_service and i.verified_at<=now() and p.enabled and not p.review and p.accepted_at<=now()
 and i.data->>'status'='suspended' and i.data->>'suspensionReason'='billing')
 or (panel_credit_state_v1(p_user)->>'restricted')::boolean
 or exists(select from panel_debts_v1 where user_id=p_user and service_id=p_service and outstanding>0)
 then raise exception 'Service not eligible';end if;
 insert into panel_requests(user_id,kind,data) values(p_user,'reactivation-review-v1',jsonb_build_object('serviceId',p_service)) returning id into rid;
 insert into panel_notifications(user_id,title,body,important,event) values(p_user,
 '{"fa":"درخواست بازفعال‌سازی ثبت شد","en":"Reactivation review requested"}',
 '{"fa":"فعال‌سازی هنوز تأیید نشده است.","en":"Activation is not yet confirmed."}',true,
 jsonb_build_object('eventId',rid,'resourceId',p_service,'userId',p_user,'accountId',p_user,'operationId',rid,'correlationId',rid,
 'timestamp',now(),'severity','processing','eventType','reactivation','status','pending','messageKey','reactivation.review'));
 return rid;
end $$;
revoke all on function panel_request_resume_v1(uuid,text) from public,anon,authenticated;
grant execute on function panel_request_resume_v1(uuid,text) to service_role;

-- The account lock used by debt allocation also covers the last order check.
create function public.panel_restrict_order_v1() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.data ?| array['quoteReference','hostingUpgrade','renewal'] and exists(select from panel_credit_policy_v1 where user_id=new.user_id and enabled) then
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
  if (panel_credit_state_v1(new.user_id)->>'restricted')::boolean then raise exception 'Financial restriction';end if;
 end if;
 return new;
end $$;
create trigger restrict_new_orders before insert on panel_invoices for each row execute function panel_restrict_order_v1();
revoke all on function panel_restrict_order_v1() from public,anon,authenticated;

-- Service-only, retryable check. External dispatch evidence is separate from an in-app message.
create function public.panel_review_debt_v1(p_user uuid,p_debt uuid) returns text language plpgsql security definer set search_path=public,pg_temp as $$
declare d panel_debts_v1; p panel_credit_policy_v1; stage text;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 select * into strict d from panel_debts_v1 where id=p_debt and user_id=p_user for update;
 select * into strict p from panel_credit_policy_v1 where user_id=p_user and enabled and accepted_at<=now();
 if d.outstanding=0 or p.review then return 'no-action';end if;
 stage:=case when now()>=d.due_at+p.lock_after and d.final_ref<>'' and d.final_at>=d.due_at+p.restrict_after
 and d.final_at<d.due_at+p.lock_after and d.warning_ref<>'' and d.warning_at<=d.due_at and d.warning_at<d.final_at then 'locked'
 when now()>=d.due_at+p.restrict_after and d.warning_ref<>'' and d.warning_at<=d.due_at then 'restricted'
 when now()>=d.due_at then 'overdue' else 'due' end;
 if not exists(select from panel_debt_events_v1 where debt_id=p_debt and reference='status:'||stage) then
  perform panel_debt_audit_v1(p_user,p_debt,stage,d.outstanding,'status:'||stage);
 end if;
 return stage;
end $$;
revoke all on function panel_review_debt_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function panel_review_debt_v1(uuid,uuid) to service_role;
