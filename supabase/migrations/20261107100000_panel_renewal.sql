-- Add a persistent, atomic renewal workflow without rewriting existing invoices.
create index panel_requests_renewal_lookup on public.panel_requests
 (user_id, (data->>'serviceId'), (data->>'unit'), (data->>'count'))
 where kind = 'renewal' and status = 'pending';

create function public.panel_find_renewal(p_user uuid, p_service text, p_unit text, p_count integer)
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
 select i.id
 from panel_requests r join panel_invoices i
   on i.user_id = r.user_id and i.id::text = r.data->>'invoiceId'
 where r.user_id = p_user and r.kind = 'renewal' and r.status = 'pending'
   and r.data->>'serviceId' = p_service and r.data->>'unit' = p_unit
   and r.data->>'count' is not distinct from p_count::text
   and i.data->>'status' in ('Unpaid', 'Overdue')
   and (r.data->>'expiresAt')::timestamptz > statement_timestamp()
 order by r.created_at desc limit 1;
$$;
revoke all on function public.panel_find_renewal(uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.panel_find_renewal(uuid,text,text,integer) to service_role;

create function public.panel_create_renewal(
 p_user uuid, p_service text, p_unit text, p_count integer,
 p_reference text, p_expires timestamptz, p_subtotal bigint, p_invoice jsonb
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
 service panel_inventory%rowtype;
 invoice_id uuid;
 notice_id uuid;
 request_id uuid := gen_random_uuid();
 cycle text;
 service_name text;
 tax bigint;
begin
 select * into service from panel_inventory where id = p_service and user_id = p_user;
 if not found then raise exception 'Service unavailable'; end if;
 cycle := service.data->>'billingCycle';
 service_name := coalesce(service.data->>'domain', service.data->>'name', service.id);
 if p_unit is null or not coalesce(case
   when service.kind = 'hourly' or cycle = 'Hourly' then false
   when service.kind = 'domain' then p_unit = 'months' and
      (p_count = 12 or (p_count = 60 and lower(service_name) like '%.ir'))
   when cycle = 'OneTime' then p_unit = 'provider' and p_count is null
   when cycle = 'Daily' then p_unit = 'days' and p_count in (1,7,30,90)
   else p_unit = 'months' and p_count in (1,3,6,12,24)
 end, false) then raise exception 'Invalid renewal term'; end if;

 perform pg_advisory_xact_lock(hashtextextended(jsonb_build_array(
   'panel-renewal', p_user, p_service, p_unit, p_count)::text, 0));
 invoice_id := panel_find_renewal(p_user, p_service, p_unit, p_count);
 if invoice_id is not null then return invoice_id; end if;
 if p_reference is null or length(btrim(p_reference)) not between 1 and 512
   or p_expires is null or not isfinite(p_expires) or p_expires <= clock_timestamp()
   or p_subtotal is null or p_subtotal not between 1 and 100000000000
   or jsonb_typeof(p_invoice) is distinct from 'object' then
   raise exception 'Invalid or expired renewal quote';
 end if;
 invoice_id := gen_random_uuid();
 tax := round(p_subtotal / 10.0);
 insert into panel_invoices(id,user_id,data) values(invoice_id,p_user,p_invoice || jsonb_build_object(
   'id',invoice_id,'issueDate',(now() at time zone 'UTC')::date,
   'dueDate',(p_expires at time zone 'UTC')::date,'status','Unpaid','currency','TOMAN',
   'proforma',true,'tax',tax,
   'items',jsonb_build_array(jsonb_build_object('name',service_name,'description','تمدید / Renewal',
      'quantity',1,'price',p_subtotal,'period',case
        when p_unit = 'provider' then 'پوشش تأییدشده / Verified coverage'
        when p_unit = 'days' then p_count || ' روز / days'
        else p_count || ' ماه / months' end)),
   'renewal',jsonb_build_object('requestId',request_id,'serviceId',p_service,
      'unit',p_unit,'count',p_count,'months',case when p_unit = 'months' then p_count end,
      'quoteReference',p_reference,'expiresAt',p_expires)));
 insert into panel_notifications(user_id,title,body) values(p_user,
   jsonb_build_object('fa','پیش‌فاکتور تمدید صادر شد','en','Renewal proforma created'),
   jsonb_build_object('fa','پیش‌فاکتور تمدید «' || service_name || '» در بخش فاکتورها آماده است.',
      'en','The renewal proforma for ' || service_name || ' is available in Invoices.'))
 returning id into notice_id;
 insert into panel_requests(id,user_id,kind,data) values(request_id,p_user,'renewal',jsonb_build_object(
   'serviceId',p_service,'unit',p_unit,'count',p_count,'invoiceId',invoice_id,
   'notificationId',notice_id,'quoteReference',p_reference,'expiresAt',p_expires,
   'amountToman',p_subtotal + tax));
 return invoice_id;
end;
$$;
revoke all on function public.panel_create_renewal(uuid,text,text,integer,text,timestamptz,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.panel_create_renewal(uuid,text,text,integer,text,timestamptz,bigint,jsonb) to service_role;

-- Payment is a separate provider-confirmed step; never mutate the service here.
create function public.panel_sync_renewal_payment() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
 if new.data->>'status' in ('Paid','Cancelled')
   and new.data->>'status' is distinct from old.data->>'status'
   and new.data->'renewal'->>'requestId' is not null then
   update panel_requests set status = case when new.data->>'status' = 'Paid'
     then 'payment-confirmed' else 'cancelled' end
   where user_id = new.user_id and kind = 'renewal'
     and id::text = new.data->'renewal'->>'requestId' and data->>'invoiceId' = new.id::text;
 end if;
 return new;
end;
$$;
revoke all on function public.panel_sync_renewal_payment() from public,anon,authenticated;
create trigger panel_sync_renewal_payment after update of data on public.panel_invoices
 for each row execute function public.panel_sync_renewal_payment();
