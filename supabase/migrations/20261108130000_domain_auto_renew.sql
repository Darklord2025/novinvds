alter table public.panel_inventory add column domain_auto_renew boolean, add column domain_auto_renew_at timestamptz;

create function public.panel_set_domain_auto_renew(p_user uuid,p_domain text,p_enabled boolean)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare d panel_inventory;
begin
 select * into d from panel_inventory where id=p_domain and user_id=p_user and kind='domain' for update;
 if not found or p_enabled is null then raise exception 'Domain unavailable';end if;
 if d.domain_auto_renew is distinct from p_enabled then
   update panel_inventory set domain_auto_renew=p_enabled,domain_auto_renew_at=now() where id=d.id;
   insert into panel_requests(user_id,kind,status,data) values(p_user,'domain-auto-renew-setting','confirmed',
     jsonb_build_object('domainId',d.id,'enabled',p_enabled));
 end if;
 return p_enabled;
end $$;
revoke all on function public.panel_set_domain_auto_renew(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.panel_set_domain_auto_renew(uuid,text,boolean) to service_role;

create function public.panel_domain_expiry(p_data jsonb) returns date
language plpgsql immutable set search_path=public,pg_temp as $$
declare expiry text := p_data->>'expiry';
begin
 if expiry ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return expiry::date;end if;
 return null;
exception when datetime_field_overflow or invalid_datetime_format then return null;
end $$;

create table public.panel_domain_renewal_jobs(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 domain_id text not null references public.panel_inventory(id) on delete cascade,
 expiry date not null,
 invoice_id uuid unique references public.panel_invoices(id),
 state text not null default 'pending' check(state in ('pending','quoted','renewed','failed')),
 lease uuid, next_at timestamptz not null default now(), attempts int not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 registrar_reference text, last_error text,
 unique(domain_id,expiry)
);
alter table public.panel_domain_renewal_jobs enable row level security;
revoke all on public.panel_domain_renewal_jobs from public,anon,authenticated;
grant all on public.panel_domain_renewal_jobs to service_role;
create index panel_domain_renewal_jobs_due on public.panel_domain_renewal_jobs(state,next_at);

create function public.panel_claim_domain_renewals(p_days integer,p_limit integer,p_fulfill boolean)
returns table(id uuid,lease uuid,user_id uuid,domain_id text,expiry date,invoice_id uuid,phase text,
 domain_name text, payment_reference text, quote_reference text)
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if p_days is null or p_days not between 1 and 60 or p_limit is null or p_limit not between 1 and 20
   then raise exception 'Invalid renewal schedule';end if;
 insert into panel_domain_renewal_jobs(user_id,domain_id,expiry)
 select d.user_id,d.id,panel_domain_expiry(d.data) from panel_inventory d
 where d.kind='domain' and coalesce(d.domain_auto_renew,d.data->'autoRenew'='true'::jsonb,false)
   and d.data->>'status' in ('active','expiring')
   and panel_domain_expiry(d.data) between current_date and current_date+p_days
   and not exists(select 1 from panel_domain_renewal_jobs j where j.domain_id=d.id and j.expiry=panel_domain_expiry(d.data))
 order by panel_domain_expiry(d.data),d.id limit p_limit
 on conflict on constraint panel_domain_renewal_jobs_domain_id_expiry_key do nothing;
 return query
 with due as (
   select j.id from panel_domain_renewal_jobs j join panel_inventory d on d.id=j.domain_id and d.user_id=j.user_id
   where j.next_at<=now() and panel_domain_expiry(d.data)=j.expiry
     and ((j.state='pending' and coalesce(d.domain_auto_renew,d.data->'autoRenew'='true'::jsonb,false)
           and d.data->>'status' in ('active','expiring'))
       or (p_fulfill and j.state='quoted' and exists(
          select 1 from panel_payment_settlements p join panel_invoices i on i.id=p.invoice_id and i.user_id=p.user_id
          where p.invoice_id=j.invoice_id and p.user_id=j.user_id and i.data->>'status'='Paid' and p.amount_toman=i.settled_toman)))
   order by j.next_at,j.id limit p_limit for update of j skip locked
 ), leased as (
   update panel_domain_renewal_jobs j set lease=gen_random_uuid(),next_at=now()+interval '5 minutes'
   where j.id in (select due.id from due) returning j.*
 )
 select j.id,j.lease,j.user_id,j.domain_id,j.expiry,j.invoice_id,
   case when j.state='pending' then 'quote' else 'fulfill' end,
   coalesce(d.data->>'domain',d.id),p.payment_reference,i.data->'renewal'->>'quoteReference'
 from leased j join panel_inventory d on d.id=j.domain_id
 left join panel_invoices i on i.id=j.invoice_id
 left join lateral (select x.payment_reference from panel_payment_settlements x
   where x.invoice_id=j.invoice_id and x.user_id=j.user_id order by x.settled_at limit 1) p on true;
end $$;
revoke all on function public.panel_claim_domain_renewals(integer,integer,boolean) from public,anon,authenticated;
grant execute on function public.panel_claim_domain_renewals(integer,integer,boolean) to service_role;

create function public.panel_finish_domain_renewal(p_id uuid,p_lease uuid,p_step text,p_data jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare j panel_domain_renewal_jobs; d panel_inventory; new_expiry date; result uuid; failure text;
begin
 select * into j from panel_domain_renewal_jobs where id=p_id and lease=p_lease and next_at>now() for update;
 if not found then raise exception 'Domain renewal lease unavailable';end if;
 select * into d from panel_inventory where id=j.domain_id and user_id=j.user_id and kind='domain' for update;
 if not found or panel_domain_expiry(d.data) is distinct from j.expiry then raise exception 'Domain changed';end if;
 if p_step='quote' and j.state='pending' then
   if not coalesce(d.domain_auto_renew,d.data->'autoRenew'='true'::jsonb,false)
      or d.data->>'status' not in ('active','expiring') or p_data->'eligible' is distinct from 'true'::jsonb
     then raise exception 'Domain renewal unavailable';end if;
   result:=panel_create_renewal(j.user_id,j.domain_id,'months',12,p_data->>'reference',
     (p_data->>'expiresAt')::timestamptz,(p_data->>'subtotalToman')::bigint,'{}'::jsonb);
   update panel_domain_renewal_jobs set invoice_id=result,state='quoted',attempts=0,next_at=now(),lease=null,updated_at=now(),last_error=null where id=j.id;
 elsif p_step='renewed' and j.state='quoted' then
   new_expiry:=panel_domain_expiry(jsonb_build_object('expiry',p_data->>'expiry'));
   if new_expiry is null or new_expiry<=j.expiry or new_expiry>j.expiry+interval '11 years'
     or p_data->>'status' is distinct from 'renewed' or nullif(btrim(p_data->>'reference'),'') is null
     or not exists(select 1 from panel_payment_settlements p join panel_invoices i on i.id=p.invoice_id
       where p.invoice_id=j.invoice_id and p.user_id=j.user_id and i.user_id=j.user_id
         and i.data->>'status'='Paid' and p.amount_toman=i.settled_toman) then
     raise exception 'Verified payment and registrar confirmation required';end if;
   update panel_inventory set data=data||jsonb_build_object('expiry',new_expiry,'status','active'),
     verified_at=now() where id=j.domain_id and user_id=j.user_id;
   update panel_domain_renewal_jobs set state='renewed',registrar_reference=left(p_data->>'reference',180),
     lease=null,updated_at=now(),last_error=null where id=j.id;
   insert into panel_notifications(user_id,title,body) values(j.user_id,
     '{"fa":"تمدید دامنه تأیید شد","en":"Domain renewal confirmed"}',
     '{"fa":"رجیسترار تمدید را تأیید کرد؛ تاریخ جدید در مدیریت دامنه ثبت شده است.","en":"The registrar confirmed renewal. Domain management shows the new expiry."}');
   result:=j.invoice_id;
 elsif p_step in ('retry','failure') then
   failure:=case when p_data->>'code' in ('provider-pending','quote-unavailable','registrar-unavailable','invalid-confirmation')
      then p_data->>'code' else 'renewal-unavailable' end;
   update panel_domain_renewal_jobs set attempts=attempts+1,
     state=case when p_step='failure' or attempts>=4 then 'failed' else state end,
     last_error=failure,lease=null,next_at=now()+interval '2 hours',updated_at=now() where id=j.id;
   if p_step='failure' or j.attempts>=4 then
     insert into panel_notifications(user_id,title,body,important) values(j.user_id,
       '{"fa":"تمدید دامنه نیاز به بررسی دارد","en":"Domain renewal needs review"}',
       '{"fa":"تمدید از سوی رجیسترار تأیید نشد. وضعیت دامنه یا فاکتور را بررسی کنید.","en":"Renewal was not confirmed. Review the domain or its invoice."}',true);
   end if;
 else raise exception 'Invalid domain renewal transition';end if;
 return result;
end $$;
revoke all on function public.panel_finish_domain_renewal(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.panel_finish_domain_renewal(uuid,uuid,text,jsonb) to service_role;
