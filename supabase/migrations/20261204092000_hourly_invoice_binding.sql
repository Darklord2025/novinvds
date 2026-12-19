create table public.panel_hourly_statement_invoices(
 user_id uuid not null references auth.users(id),service_id text not null,starts_at timestamptz not null,
 provider text not null,reference text not null,invoice_id uuid unique not null references public.panel_invoices,
 primary key(user_id,service_id,starts_at),unique(provider,reference)
);
alter table public.panel_hourly_statement_invoices enable row level security;
revoke all on public.panel_hourly_statement_invoices from public,anon,authenticated,service_role;

create function public.panel_hourly_invoice_v1(p_user uuid,p_service text,p_agreement text,p_source jsonb,p_statement jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare inv uuid; prior panel_hourly_statement_invoices; items jsonb; start_at timestamptz:=(p_statement->>'start')::timestamptz;
 finish timestamptz:=(p_statement->>'end')::timestamptz; service panel_inventory; subtotal bigint;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 select * into service from panel_inventory where id=p_service and user_id=p_user for share;
 if not found or service.verified_at is null or service.data->>'billingCycle' is distinct from 'Hourly' or
 service.data->>'meterAgreementV1' is distinct from p_agreement or nullif(p_agreement,'') is null or
 (service.data->'providerOperationsV1') @> p_source is not true or nullif(p_source->>'providerId','') is null or
 nullif(p_source->>'providerServerId','') is null or nullif(p_source->>'datacenterId','') is null or
 (p_statement->>'billable')::boolean is not true or finish is null or start_at is null or mod(extract(epoch from start_at),3600)<>0
 or finish>now() or finish<>start_at+interval '1 hour' or length(p_statement->>'reference') not between 1 and 120 then
  raise exception 'Hourly billing agreement unavailable';
 end if;
 select * into prior from panel_hourly_statement_invoices where user_id=p_user and service_id=p_service and starts_at=start_at;
 if found then
  if prior.reference is distinct from p_statement->>'reference' or not exists(select 1 from panel_invoices where id=prior.invoice_id and data->'meteredStatement'=p_statement) then raise exception 'Statement changed'; end if;
  return prior.invoice_id;
 end if;
 select sum((m->>'amountToman')::bigint), jsonb_agg(jsonb_build_object('name',m->>'meter','description',p_service||' · '||(m->>'unit'),
   'quantity',1,'price',(m->>'amountToman')::bigint,'period',p_statement->>'start')) into subtotal,items from jsonb_array_elements(p_statement->'lines') m;
 if subtotal is null or subtotal<=0 or subtotal is distinct from (p_statement->>'subtotalToman')::bigint then raise exception 'Invalid metered total'; end if;
 inv:=panel_create_order_invoice(p_user,jsonb_build_object('status','Unpaid','currency','TOMAN','proforma',true,'issueDate',current_date,
   'dueDate',current_date,'items',items,'meteredService',p_service,'meteredStatement',p_statement),null);
 insert into panel_hourly_statement_invoices values(p_user,p_service,start_at,p_source->>'providerId',p_statement->>'reference',inv);
 return inv;
end $$;
revoke all on function public.panel_hourly_invoice_v1(uuid,text,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.panel_hourly_invoice_v1(uuid,text,text,jsonb,jsonb) to service_role;
