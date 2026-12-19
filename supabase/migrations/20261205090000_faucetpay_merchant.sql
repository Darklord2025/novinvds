-- Hosted Merchant invoices use the existing requests, approved USDT rate and ledger.
create unique index panel_faucetpay_key on public.panel_requests(user_id,(data->>'requestKey')) where kind='faucetpay';
create unique index panel_faucetpay_capture on public.panel_requests((data->>'capture')) where kind='faucetpay' and data ? 'capture';
create function public.panel_faucetpay_open_v1(p_user uuid,p_key uuid,p_amount bigint,p_merchant text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare r panel_requests; q panel_tron_rates;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 select * into r from panel_requests where kind='faucetpay' and user_id=p_user and data->>'requestKey'=p_key::text;
 if found then
  if (r.data->>'amountToman')::bigint is distinct from p_amount or r.data->>'merchant' is distinct from p_merchant or r.status<>'awaiting_payment' or (r.data->>'expiresAt')::timestamptz<=now() then raise exception 'Request unavailable';end if;
 else
  select * into q from panel_tron_rates where starts_at<=now() and expires_at>now()+interval '1 minute' order by starts_at desc,id limit 1;
  if not found or p_key is null or p_amount is null or p_amount not between 1 and 100000000000 or nullif(p_merchant,'') is null then raise exception 'Quote unavailable';end if;
  if (select count(*) from panel_requests where user_id=p_user and kind='faucetpay' and created_at>now()-interval '1 hour')>=5 then raise exception 'Too many requests';end if;
  insert into panel_requests(user_id,kind,status,data) values(p_user,'faucetpay','awaiting_payment',jsonb_build_object('requestKey',p_key,'merchant',p_merchant,'rateId',q.id,'amountToman',p_amount,'units',ceil(p_amount::numeric*1000000/q.toman)::bigint::text,'expiresAt',least(q.expires_at,now()+interval '20 minutes'))) returning * into r;
 end if;
 return jsonb_build_object('id',r.id,'units',r.data->>'units');
end $$;
create function public.panel_faucetpay_post_v1(p_request uuid,p_merchant text,p_reference text,p_units numeric,p_digest text) returns text
language plpgsql security definer set search_path=public,pg_temp as $$
declare r panel_requests; result text;
begin
 select * into strict r from panel_requests where id=p_request and kind='faucetpay' for update;
 if p_digest is null or p_digest !~ '^[a-f0-9]{64}$' or p_merchant is distinct from r.data->>'merchant' or p_reference is null or p_reference !~ '^[A-Za-z0-9_.-]{1,120}$' or p_units is null or p_units<=0 then raise exception 'Merchant evidence mismatch';end if;
 if r.data ? 'capture' then
  if r.data->>'capture' is distinct from p_reference or (r.data->>'receivedUnits')::numeric is distinct from p_units then raise exception 'Conflicting capture'; end if;
  return r.status;
 end if;
 result:=case when (r.data->>'units')::numeric=p_units and now()<=(r.data->>'expiresAt')::timestamptz then 'paid' else 'manual_review' end;
 if result='paid' then
  insert into panel_ledger(user_id,category,description,amount_toman,status,wallet_kind,provider_reference) values(r.user_id,'deposit','FaucetPay Merchant',(r.data->>'amountToman')::bigint,'confirmed','credit','faucetpay:'||p_reference);
 end if;
 update panel_requests set status=result,data=data||jsonb_build_object('capture',p_reference,'callbackDigest',p_digest,'receivedUnits',p_units::text) where id=r.id;
 return result;
end $$;
revoke all on function public.panel_faucetpay_open_v1(uuid,uuid,bigint,text),public.panel_faucetpay_post_v1(uuid,text,text,numeric,text) from public,anon,authenticated;
grant execute on function public.panel_faucetpay_open_v1(uuid,uuid,bigint,text),public.panel_faucetpay_post_v1(uuid,text,text,numeric,text) to service_role;

create function public.panel_faucetpay_ready_v1() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from panel_tron_rates where starts_at<=now() and expires_at>now()+interval '1 minute');
$$;
revoke all on function public.panel_faucetpay_ready_v1() from public,anon,authenticated;
grant execute on function public.panel_faucetpay_ready_v1() to service_role;
