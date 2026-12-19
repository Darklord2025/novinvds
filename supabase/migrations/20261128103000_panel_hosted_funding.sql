-- Hosted bank payments use the existing request and ledger, with an explicit
-- merchant binding. Gateways remain unavailable until configured by operations.
create table public.panel_funding_gateways(
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  active boolean not null default false,
  label text not null check (length(trim(label)) between 1 and 100),
  merchant_reference text not null check (length(trim(merchant_reference)) between 1 and 140),
  hosted_domain text not null check (hosted_domain ~ '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$'),
  min_toman bigint not null check (min_toman between 1 and 100000000000),
  max_toman bigint not null check (max_toman between min_toman and 100000000000),
  fee_toman bigint not null default 0 check (fee_toman between 0 and 1000000000)
);
alter table public.panel_funding_gateways enable row level security;
revoke all on public.panel_funding_gateways from public,anon,authenticated;
grant select,insert,update on public.panel_funding_gateways to service_role;
create unique index panel_hosted_funding_request_key
  on public.panel_requests(user_id,(data->>'requestKey')) where kind='wallet-gateway';

create function public.panel_gateway_funding_open_v1(p_user uuid,p_gateway text,p_key uuid,p_amount bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  gateway public.panel_funding_gateways;
  request public.panel_requests;
  owner_iban text;
begin
  if p_key is null or p_amount is null or p_gateway is null then raise exception 'Invalid gateway request'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  select * into gateway from public.panel_funding_gateways where id=p_gateway and active for share;
  owner_iban := public.panel_bank_owner_v1(p_user,null);
  if gateway.id is null or owner_iban is null or p_amount not between gateway.min_toman and gateway.max_toman then
    raise exception 'Gateway, bank ownership or amount unavailable';
  end if;
  select * into request from public.panel_requests where user_id=p_user and kind='wallet-gateway' and data->>'requestKey'=p_key::text;
  if found then
    if request.status<>'awaiting_payment' or (request.data->>'expiresAt')::timestamptz<=clock_timestamp()
       or request.data->>'gateway' is distinct from p_gateway or (request.data->>'amountToman')::bigint is distinct from p_amount
       or request.data->>'merchant' is distinct from gateway.merchant_reference
       or request.data->>'domain' is distinct from gateway.hosted_domain
       or (request.data->>'feeToman')::bigint is distinct from gateway.fee_toman
       or request.data->>'iban' is distinct from owner_iban then raise exception 'Gateway request closed or changed'; end if;
  else
    insert into public.panel_requests(user_id,kind,status,data) values (p_user,'wallet-gateway','awaiting_payment',
      jsonb_build_object('requestKey',p_key,'gateway',p_gateway,'amountToman',p_amount,'currency','TOMAN',
        'feeToman',gateway.fee_toman,'payableToman',p_amount+gateway.fee_toman,
        'merchant',gateway.merchant_reference,'domain',gateway.hosted_domain,'iban',owner_iban,
        'expiresAt',clock_timestamp()+interval '30 minutes'))
      returning * into request;
  end if;
  return request.data||jsonb_build_object('id',request.id);
end;
$$;

create function public.panel_gateway_funding_settle_v1(
  p_request uuid,p_gateway text,p_external_id text,p_merchant text,p_currency text,p_paid bigint,p_iban text
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid;
  request public.panel_requests;
  prior public.panel_bank_reconciliations;
  ledger_id uuid;
  settlement_key text;
begin
  if p_gateway is null or p_gateway !~ '^[a-z0-9-]{1,40}$' or p_external_id is null
     or p_external_id !~ '^[A-Za-z0-9:_.-]{4,120}$' then raise exception 'Invalid verified gateway transaction'; end if;
  select user_id into owner_id from public.panel_requests where id=p_request and kind='wallet-gateway';
  if not found then raise exception 'Gateway request unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
  select * into request from public.panel_requests where id=p_request and kind='wallet-gateway' for update;
  if p_gateway is distinct from request.data->>'gateway' or p_merchant is distinct from request.data->>'merchant'
      or p_currency is distinct from request.data->>'currency' or p_paid is distinct from (request.data->>'payableToman')::bigint
      or p_iban is distinct from request.data->>'iban'
      then raise exception 'Gateway settlement does not match the request'; end if;
  settlement_key := 'gateway:'||p_gateway||':'||p_external_id;
  select * into prior from public.panel_bank_reconciliations where request_id=p_request;
  if found then
    if prior.external_id=settlement_key then return prior.ledger_id; end if;
    raise exception 'Gateway request already reconciled';
  end if;
  if request.status<>'awaiting_payment' or public.panel_bank_owner_v1(owner_id,p_iban) is null
     then raise exception 'Gateway request or owner is not eligible'; end if;
  insert into public.panel_ledger(user_id,category,description,amount_toman,status,wallet_kind,provider_reference)
    values(owner_id,'deposit','Hosted bank payment',(request.data->>'amountToman')::bigint,'confirmed','credit','gateway-v1:'||p_request::text)
    returning id into ledger_id;
  insert into public.panel_bank_reconciliations(request_id,source,external_id,ledger_id)
    values(p_request,'provider:'||p_gateway,settlement_key,ledger_id);
  update public.panel_requests set status='settled',data=data||jsonb_build_object('settledAt',clock_timestamp()) where id=p_request;
  insert into public.panel_notifications(user_id,title,body) values(owner_id,
    '{"fa":"پرداخت درگاه تأیید شد","en":"Gateway payment verified"}',
    jsonb_build_object('fa','شناسه پرداخت · '||p_request::text,'en','Payment ID · '||p_request::text));
  return ledger_id;
end;
$$;

revoke all on function public.panel_gateway_funding_open_v1(uuid,text,uuid,bigint),
 public.panel_gateway_funding_settle_v1(uuid,text,text,text,text,bigint,text) from public,anon,authenticated;
grant execute on function public.panel_gateway_funding_open_v1(uuid,text,uuid,bigint),
 public.panel_gateway_funding_settle_v1(uuid,text,text,text,text,bigint,text) to service_role;
