-- Watch-only public material. No destinations, rates or checkpoints are seeded.
create table public.panel_tron_addresses(
  hex text primary key check(hex ~ '^[0-9a-f]{40}$'),
  manifest_ref text not null check(length(trim(manifest_ref)) between 4 and 120),
  approved_by text not null, reviewed_by text not null check(reviewed_by<>approved_by),
  imported_at timestamptz not null default now()
);
create table public.panel_tron_rates(
  id uuid primary key default gen_random_uuid(), source_reference text unique not null,
  toman bigint not null check(toman between 1 and 1000000000),
  starts_at timestamptz not null, expires_at timestamptz not null,
  check(expires_at>starts_at and expires_at<=starts_at+interval '1 hour')
);
create table public.panel_tron_cursor(
  network text primary key check(network='tron-mainnet'), height bigint not null check(height>=0),
  hash text not null check(hash ~ '^[0-9a-f]{64}$'), block_at timestamptz not null, witnessed_at timestamptz
);
create table public.panel_tron_intents(
  request_id uuid primary key references public.panel_requests(id), hex text unique not null references public.panel_tron_addresses(hex),
  invoice_id uuid references public.panel_invoices(id), rate_id uuid not null references public.panel_tron_rates(id),
  units bigint not null check(units>0), settled_at timestamptz, ledger_id uuid unique references public.panel_ledger(id)
);
create unique index panel_tron_request_key on public.panel_requests(user_id,(data->>'requestKey')) where kind='tron-payment';
create index panel_tron_invoice on public.panel_tron_intents(invoice_id);
create table public.panel_tron_events(
  tx text not null check(tx ~ '^[0-9a-f]{64}$'), log_index integer not null check(log_index>=0),
  request_id uuid not null references public.panel_tron_intents(request_id),
  contract text not null check(contract ~ '^[0-9a-f]{40}$'), units numeric(78,0) not null check(units>0),
  block_height bigint not null, block_hash text not null, block_at timestamptz not null,
  primary key(tx,log_index)
);
create index panel_tron_events_intent on public.panel_tron_events(request_id);
do $$ declare t text; begin
 foreach t in array array['panel_tron_addresses','panel_tron_rates','panel_tron_cursor','panel_tron_intents','panel_tron_events'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
 end loop;
end $$;
grant select on public.panel_tron_cursor to service_role;
-- Operations approve manifest and rate imports outside the application role.
create function public.panel_tron_ready_v1() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from panel_tron_cursor where block_at between now()-interval '5 minutes' and now() and witnessed_at>now()-interval '5 minutes')
 and exists(select 1 from panel_tron_rates where starts_at<=now() and expires_at>now()+interval '1 minute')
 and exists(select 1 from panel_tron_addresses a where not exists(select 1 from panel_tron_intents i where i.hex=a.hex))
$$;
create function public.panel_tron_open_v1(p_user uuid,p_key uuid,p_amount bigint,p_invoice uuid default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare r panel_requests; q panel_tron_rates; target text; inv jsonb; credit bigint:=p_amount; deadline timestamptz;
begin
 if p_key is null or p_user is null then raise exception 'Missing identity'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 select * into r from panel_requests where user_id=p_user and kind='tron-payment' and data->>'requestKey'=p_key::text;
 if found then
   if (r.data->>'invoiceId')::uuid is distinct from p_invoice or (p_invoice is null and (r.data->>'amountToman')::bigint is distinct from p_amount)
   then raise exception 'Changed payment request'; end if;
   return r.id;
 end if;
 if p_invoice is not null then
  select data into inv from panel_invoices where user_id=p_user and id=p_invoice for share;
  if not found or inv->>'currency' is distinct from 'TOMAN' or coalesce(inv->>'status','') not in ('Unpaid','Overdue')
  then raise exception 'Invoice not payable'; end if;
  select sum((item->>'price')::bigint*(item->>'quantity')::bigint) into credit from jsonb_array_elements(inv->'items') item;
  credit:=credit+coalesce((inv->>'tax')::bigint,0)-coalesce((inv->>'discount')::bigint,0);
  select p.* into r from panel_requests p join panel_tron_intents i on p.id=i.request_id
    where i.invoice_id=p_invoice and p.user_id=p_user and i.settled_at is null and (p.data->>'expiresAt')::timestamptz>now()
    order by p.created_at desc limit 1;
  if found then return r.id; end if;
 end if;
 if credit is null or credit not between 1 and 100000000000 or not panel_tron_ready_v1()
 or (select count(*) from panel_requests where user_id=p_user and kind='tron-payment' and created_at>now()-interval '1 hour')>=5
 then raise exception 'Payment unavailable'; end if;
 select * into strict q from panel_tron_rates where starts_at<=now() and expires_at>now()+interval '1 minute' order by starts_at desc,id limit 1;
 deadline:=least(q.expires_at,now()+interval '20 minutes', (inv#>>'{renewal,expiresAt}')::timestamptz,(inv#>>'{hostingUpgrade,expiresAt}')::timestamptz);
 if deadline<=now() then raise exception 'Quote expired'; end if;
 select a.hex into target from panel_tron_addresses a where not exists(select 1 from panel_tron_intents i where i.hex=a.hex)
 order by a.imported_at,a.hex limit 1 for update of a skip locked;
 if target is null then raise exception 'Address pool exhausted'; end if;
 insert into panel_requests(user_id,kind,status,data) values(p_user,'tron-payment','awaiting_payment',
 jsonb_build_object('requestKey',p_key,'amountToman',credit,'expiresAt',deadline,'invoiceId',p_invoice)) returning * into r;
 insert into panel_tron_intents(request_id,hex,invoice_id,rate_id,units) values(r.id,target,p_invoice,q.id,ceil(credit::numeric*1000000/q.toman));
 return r.id;
end $$;
alter table public.panel_tickets add column tron_intent_id uuid references public.panel_tron_intents(request_id);
create index panel_ticket_tron_intent on public.panel_tickets(tron_intent_id) where tron_intent_id is not null;
create function public.panel_tron_detail_v1(p_user uuid,p_request uuid) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('id',r.id,'method','crypto','status',case when r.status='awaiting_payment' and (r.data->>'expiresAt')::timestamptz<=now() then 'expired' else r.status end,
 'amountToman',(r.data->>'amountToman')::bigint,'createdAt',r.created_at,'expiresAt',r.data->>'expiresAt',
 'crypto',jsonb_build_object('reviewTicket',(select t.number from panel_tickets t where t.tron_intent_id=r.id and t.user_id=r.user_id and t.status<>'closed' order by t.created_at desc limit 1),'hex',i.hex,'invoiceId',i.invoice_id,'units',i.units::text,'rateToman',q.toman,
 'receivedUnits',(select coalesce(sum(e.units),0)::text from panel_tron_events e where e.request_id=r.id and e.contract='a614f803b6fd780986a42c78ec9c7f77e6ded13c')))
 from panel_requests r join panel_tron_intents i on i.request_id=r.id join panel_tron_rates q on q.id=i.rate_id where r.id=p_request and r.user_id=p_user
$$;
-- Both independent solidified node observations must agree before the worker calls this.
-- Compare-and-swap the cursor, save evidence and settle together in one transaction.
create function public.panel_tron_block_v1(p_height bigint,p_parent text,p_hash text,p_time timestamptz,p_events jsonb)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare cur panel_tron_cursor; e jsonb; i panel_tron_intents; r panel_requests; total numeric;
 next_state text; ref text; affected uuid[]:='{}'; rid uuid; ledger uuid; credit bigint; late boolean;
 token constant text:='a614f803b6fd780986a42c78ec9c7f77e6ded13c';
begin
 select * into strict cur from panel_tron_cursor where network='tron-mainnet' for update;
 if p_height is distinct from cur.height+1 or cur.hash is distinct from p_parent then return false; end if;
 if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_time is null or p_time<=cur.block_at or p_time>now()+interval '30 seconds'
 or jsonb_typeof(p_events) is distinct from 'array' then raise exception 'Invalid block'; end if;
 for e in select value from jsonb_array_elements(p_events) loop
  select * into i from panel_tron_intents where hex=e->>'to';
  if not found then continue; end if;
  insert into panel_tron_events values(e->>'tx',(e->>'index')::integer,i.request_id,e->>'contract',(e->>'units')::numeric,p_height,p_hash,p_time);
  if not i.request_id=any(affected) then affected:=array_append(affected,i.request_id); end if;
 end loop;
 foreach rid in array affected loop
  ledger:=null;
  select * into strict i from panel_tron_intents where request_id=rid;
  select * into strict r from panel_requests where id=rid;
  perform pg_advisory_xact_lock(hashtextextended(r.user_id::text,0));
  select coalesce(sum(units),0),bool_or(block_at>(r.data->>'expiresAt')::timestamptz or block_at<r.created_at)
  into total,late from panel_tron_events where request_id=rid and contract=token;
  next_state:=case when total=0 then 'wrong_asset' when late then 'late_payment' when total>i.units then 'overpaid'
    when total<i.units then 'partially_paid' else 'paid' end;
  if next_state='paid' and i.settled_at is null then
   ref:='tron-v1:'||rid::text; credit:=(r.data->>'amountToman')::bigint;
   if i.invoice_id is null then
    insert into panel_ledger(user_id,category,description,amount_toman,status,wallet_kind,provider_reference)
     values(r.user_id,'deposit','USDT / TRC20',credit,'confirmed','credit',ref) returning id into ledger;
   else
    begin
     perform panel_settle_invoice_detailed(r.user_id,i.invoice_id,ref,jsonb_build_array(jsonb_build_object(
       'method','crypto','amountToman',credit,'paidAt',p_time,'reference',ref)));
    exception when raise_exception then next_state:='manual_review'; end;
   end if;
   if next_state='paid' then update panel_tron_intents set settled_at=now(),ledger_id=ledger where request_id=rid; end if;
  end if;
  update panel_requests set status=next_state where id=rid;
 end loop;
 update panel_tron_cursor set height=p_height,hash=p_hash,block_at=p_time,witnessed_at=clock_timestamp() where network=cur.network;
 return true;
end $$;
revoke all on function public.panel_tron_ready_v1(),public.panel_tron_open_v1(uuid,uuid,bigint,uuid),public.panel_tron_detail_v1(uuid,uuid), public.panel_tron_block_v1(bigint,text,text,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.panel_tron_ready_v1(),public.panel_tron_open_v1(uuid,uuid,bigint,uuid),public.panel_tron_detail_v1(uuid,uuid), public.panel_tron_block_v1(bigint,text,text,timestamptz,jsonb) to service_role;

create table public.panel_tron_audit(
 id bigint generated always as identity primary key, request_id uuid not null references public.panel_requests(id),
 state text not null, recorded_at timestamptz not null default clock_timestamp()
);
alter table public.panel_tron_audit enable row level security;
revoke all on public.panel_tron_audit from public,anon,authenticated,service_role;
create index panel_tron_audit_request on public.panel_tron_audit(request_id,id);
create function public.panel_tron_audit_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.kind='tron-payment' and (tg_op='INSERT' or new.status is distinct from old.status) then
  insert into public.panel_tron_audit(request_id,state) values(new.id,new.status);
  if new.status in ('paid','late_payment','overpaid','manual_review','wrong_asset','partially_paid') then
   insert into public.panel_notifications(user_id,title,body) values(new.user_id,
     '{"fa":"وضعیت پرداخت تتر تغییر کرد","en":"USDT payment status changed"}',
     jsonb_build_object('fa','پیگیری پرداخت در کیف پول · '||new.id,'en','Track payment in your wallet · '||new.id));
  end if;
 end if;
 return null;
end $$;
revoke all on function public.panel_tron_audit_change() from public,anon,authenticated;
create trigger panel_tron_payment_audit after insert or update of status on public.panel_requests for each row
 when (new.kind='tron-payment') execute function public.panel_tron_audit_change();

-- Read-only tenant export. The Edge caller authorizes Billing staff and supplies the
-- deployment's trusted tenant scope; downstream agents never receive a service key.
create function public.panel_tron_reconciliation_v1(p_request uuid) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('intentId',r.id,'ownerId',r.user_id,'invoiceId',i.invoice_id,'state',case when r.status='awaiting_payment' and (r.data->>'expiresAt')::timestamptz<=now() then 'expired' else r.status end,'addressHex',i.hex,'decimals',6,'rateToman',rate.toman,'quotedToman',(r.data->>'amountToman')::bigint,
 'unsupportedTokenSeen',exists(select 1 from panel_tron_events e where e.request_id=r.id and e.contract<>'a614f803b6fd780986a42c78ec9c7f77e6ded13c'),
 'expectedUnits',i.units::text,'quoteRef',rate.source_reference,'expiresAt',r.data->>'expiresAt','settledAt',i.settled_at,'ledgerId',i.ledger_id,
 'postingMatched',case when i.settled_at is null then null when i.invoice_id is null then exists(select 1 from panel_ledger l where l.id=i.ledger_id
  and l.user_id=r.user_id and l.amount_toman=(r.data->>'amountToman')::bigint and l.status='confirmed' and l.provider_reference='tron-v1:'||r.id)
 else exists(select 1 from panel_payment_settlements s where s.invoice_id=i.invoice_id and s.user_id=r.user_id
 and s.amount_toman=(r.data->>'amountToman')::bigint and s.payment_reference='tron-v1:'||r.id) end,
 'audit',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'at',a.recorded_at,'state',a.state) order by a.id) from
 (select * from panel_tron_audit where request_id=r.id order by id desc limit 100) a),'[]'),
 'events',coalesce((select jsonb_agg(jsonb_build_object('tx',e.tx,'logIndex',e.log_index,'units',e.units::text,'contract',e.contract,
 'blockHeight',e.block_height,'blockHash',e.block_hash,'at',e.block_at) order by e.block_height,e.tx,e.log_index) from
 (select * from panel_tron_events where request_id=r.id order by block_height desc,tx,log_index limit 100) e),'[]'))
 from panel_requests r join panel_tron_intents i on i.request_id=r.id join panel_tron_rates rate on rate.id=i.rate_id where r.id=p_request
$$;
revoke all on function public.panel_tron_reconciliation_v1(uuid) from public,anon,authenticated;
grant execute on function public.panel_tron_reconciliation_v1(uuid) to service_role;

create function public.panel_guard_new_funding_method() returns trigger language plpgsql set search_path='' as $$
declare method_id text;
begin
 if tg_table_name='panel_conversion_quotes' then method_id:=new.method;
 else method_id:=coalesce(new.data->>'gateway',new.data->>'method'); end if;
 if regexp_replace(lower(method_id),'[^a-z0-9]','','g') in ('perfectmoney','payeer','webmoney','crypto') then
   raise exception 'Hosted funding method retired';
 end if;
 return new;
end $$;
create trigger panel_block_retired_quote before insert on public.panel_conversion_quotes for each row execute function public.panel_guard_new_funding_method();
create trigger panel_block_retired_request before insert on public.panel_requests for each row
 when (new.kind in ('wallet-gateway','bank-deposit')) execute function public.panel_guard_new_funding_method();
revoke all on function public.panel_guard_new_funding_method() from public,anon,authenticated;

-- Customer reports are evidence for Billing. Only the chain worker posts payments.
create function public.panel_tron_review_ticket_v1(p_user uuid,p_request uuid,p_network text,p_hash text)
returns bigint language plpgsql security definer set search_path=public,pg_temp as $$
declare ticket_number bigint;
begin
 if p_network is null or p_network not in ('tron','ethereum','bsc','other') or
   p_hash is null or p_hash !~ '^(0x)?[0-9a-fA-F]{64}$' then raise exception 'Invalid transfer reference'; end if;
 perform 1 from panel_requests where id=p_request and user_id=p_user and kind='tron-payment' for update;
 if not found then raise exception 'Payment unavailable'; end if;
 select number into ticket_number from panel_tickets where tron_intent_id=p_request and user_id=p_user and status<>'closed'
 order by created_at desc limit 1;
 if found then return ticket_number; end if;
 insert into panel_tickets(user_id,department,subject,tron_intent_id,messages) values(p_user,'billing',
 'بررسی انتقال رمزارزی / Crypto transfer review',p_request,jsonb_build_array(jsonb_build_object('sender','customer','at',now(),
 'body','شناسه درخواست / Payment request: '||p_request||chr(10)||'شبکه اعلام‌شده / Reported network: '||p_network||
 chr(10)||'شناسه اعلام‌شده / Reported transaction: '||lower(p_hash)))) returning number into ticket_number;
 return ticket_number;
end $$;
revoke all on function public.panel_tron_review_ticket_v1(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.panel_tron_review_ticket_v1(uuid,uuid,text,text) to service_role;
