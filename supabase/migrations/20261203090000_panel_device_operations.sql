-- Admit device requests to the existing infrastructure queue and wallet reservation.
-- Replacing the functions preserves their service-role grants.
create function public.panel_mark_infrastructure_revalidated_v1(p_job uuid,p_lease uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  update public.panel_requests
    set data=data||jsonb_build_object('revalidatedAt',clock_timestamp())
    where id=p_job and status='processing' and data->>'lease'=p_lease::text
      and kind in ('ip-operation','recovery-operation','device-operation');
  return found;
end;
$$;
revoke all on function public.panel_mark_infrastructure_revalidated_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.panel_mark_infrastructure_revalidated_v1(uuid,uuid) to service_role;

create index panel_device_queue_v1 on public.panel_requests(created_at)
  where kind='device-operation' and status in ('pending','processing','provider-pending');

create or replace function public.panel_confirm_infrastructure_v1(
  p_user uuid,p_quote uuid,p_kind text,p_service text,p_selection text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q public.panel_requests;
  target_id text;
  price bigint;
begin
  if p_kind not in ('ip-operation','recovery-operation','device-operation') then
    raise exception 'Invalid operation';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  select * into q from public.panel_requests
    where id=p_quote and user_id=p_user and kind=p_kind for update;
  if not found or q.data->>'serviceId' is distinct from p_service
    or p_selection is null or not (q.data->'selections' ? p_selection) then
    raise exception 'Quote unavailable';
  end if;
  if q.status in ('pending','processing','provider-pending','completed','failed','review-required')
     and q.data->>'selection'=p_selection then
    return jsonb_build_object('id',q.id,'status',q.status);
  end if;
  if q.status<>'quoted' or (q.data->>'expiresAt')::timestamptz<=clock_timestamp() then
    raise exception 'Quote expired or already confirmed';
  end if;
  target_id := nullif(q.data->>'targetId','');
  if not exists(select 1 from public.panel_inventory where id=p_service and user_id=p_user
      and (data->'providerOperationsV1') @> (q.data->'sourceIdentity'))
    or (target_id is not null and not exists(select 1 from public.panel_inventory
      where id=target_id and user_id=p_user and (data->'providerOperationsV1') @> (q.data->'targetIdentity'))) then
    raise exception 'Service ownership or verified network changed';
  end if;
  if p_kind='device-operation' and exists (
    select 1 from public.panel_requests
      where user_id=p_user and kind='device-operation' and id<>q.id
        and data->>'serviceId'=p_service
        and status in ('pending','processing','provider-pending','review-required')
  ) then raise exception 'A device request is already in progress'; end if;
  price := coalesce((q.data->>'priceToman')::bigint,(q.data->>'costToman')::bigint,0);
  if price<0 or (price>0 and price>public.panel_wallet_available_v1(p_user,'credit')) then
    raise exception 'Insufficient available funds';
  end if;
  update public.panel_requests set status='pending',
    data=data||jsonb_build_object('selection',p_selection,'confirmedAt',clock_timestamp(),'heldToman',price,
      'revalidationRequired',q.data ? 'resumeAuthorizedAt' or p_kind='device-operation') where id=q.id;
  return jsonb_build_object('id',q.id,'status','pending');
end;
$$;

create or replace function public.panel_wallet_reserved_v1(p_user uuid,p_wallet text) returns bigint
language sql stable set search_path=public,pg_temp as $$
 select coalesce(sum(case when kind='withdraw' then (data->>'amountToman')::bigint
                          else (data->>'heldToman')::bigint end),0)::bigint
 from panel_requests
 where user_id=p_user and ((kind='withdraw' and status in ('pending','approved')
       and coalesce(data->>'walletKind','credit')=p_wallet)
   or (p_wallet='credit' and kind in ('ip-operation','recovery-operation','device-operation')
       and status in ('pending','processing','provider-pending','review-required')));
$$;

create or replace function public.panel_claim_infrastructure_v1(p_limit integer default 4)
returns setof public.panel_requests
language plpgsql security definer set search_path='' as $$
declare
  q public.panel_requests;
  prior_attempts integer;
  v_now timestamptz := clock_timestamp();
begin
  for q in select * from public.panel_requests
    where kind in ('ip-operation','recovery-operation','device-operation')
      and ((status='pending') or (status='processing' and (data->>'leaseUntil')::timestamptz<=v_now)
        or (status='provider-pending' and (data->>'retryAt')::timestamptz<=v_now))
    order by created_at limit greatest(1,least(coalesce(p_limit,4),10))
    for update skip locked
  loop
    prior_attempts := coalesce((q.data->>'attempts')::integer,0);
    if prior_attempts=0 and (q.data->>'expiresAt')::timestamptz<=v_now then
      update public.panel_requests set status='failed',
        data=data||'{"outcome":"quote-expired"}'::jsonb where id=q.id;
    elsif prior_attempts>=5 then
      update public.panel_requests set status='review-required',
        data=data||'{"outcome":"provider-result-unconfirmed"}'::jsonb where id=q.id;
    else
      update public.panel_requests set status='processing',
        data=data||jsonb_build_object('lease',gen_random_uuid(),'leaseUntil',v_now+interval '45 seconds',
          'attempts',prior_attempts+1) where id=q.id returning * into q;
      return next q;
    end if;
  end loop;
end;
$$;

create or replace function public.panel_finish_infrastructure_v1(
  p_job uuid,p_lease uuid,p_outcome text,p_reference text default null,p_result text default null
) returns boolean
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid;
  q public.panel_requests;
  cost bigint;
  operation text;
  point_id text;
begin
  if p_outcome is null or p_outcome not in ('completed','failed','provider-pending','review-required') then
    raise exception 'Invalid provider outcome';
  end if;
  select user_id into owner_id from public.panel_requests where id=p_job
    and kind in ('ip-operation','recovery-operation','device-operation');
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
  select * into q from public.panel_requests where id=p_job and status='processing'
    and data->>'lease' = p_lease::text for update;
  if not found then return false; end if;

  cost := coalesce((q.data->>'heldToman')::bigint,0);
  if p_outcome='completed' then
    if q.data @> '{"revalidationRequired":true}' and not (q.data ? 'revalidatedAt') then
      raise exception 'Provider revalidation required';
    end if;
    if p_reference is null or p_reference !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$' then
      raise exception 'Verified provider reference required';
    end if;
    if q.kind='recovery-operation' then
      operation := q.data->'request'->>'operation';
      point_id := q.data->'request'->>'pointId';
      if operation='create' and (p_result is null or p_result !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$')
        then raise exception 'Verified recovery point required'; end if;
      if operation in ('restore','delete') and p_result is distinct from point_id
        then raise exception 'Unexpected recovery point'; end if;
    end if;
    if cost>0 then
      insert into public.panel_ledger(user_id,category,description,amount_toman,status,wallet_kind,provider_reference)
        values(owner_id,'infrastructure',q.kind,-cost,'confirmed','credit','infrastructure-v1:'||p_job::text);
    end if;
  end if;
  update public.panel_requests set status=p_outcome,
    data=data||jsonb_build_object('providerReference',p_reference,'operationResult',p_result,
      'finishedAt',clock_timestamp(),'retryAt',clock_timestamp()+interval '2 minutes')
    where id=p_job;
  if p_outcome='completed' then
    insert into public.panel_notifications(user_id,title,body)
      values(owner_id,'{"fa":"درخواست زیرساخت انجام شد","en":"Infrastructure request completed"}',
        jsonb_build_object('fa','شناسه درخواست · '||p_job::text,'en','Request ID · '||p_job::text));
  end if;
  if p_outcome in ('failed','review-required') and q.kind='device-operation' then
    insert into public.panel_notifications(user_id,title,body)
      values(owner_id,'{"fa":"درخواست دستگاه نیاز به پیگیری دارد","en":"Device request needs attention"}',
        jsonb_build_object('fa','شناسه درخواست · '||p_job::text,'en','Request ID · '||p_job::text));
  end if;
  return true;
end;
$$;

create or replace function public.panel_infrastructure_funding_v1(
  p_user uuid,p_quote uuid,p_kind text,p_service text,p_selection text,p_authorize boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  request public.panel_requests;
  missing_toman bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  select * into request from public.panel_requests
    where id=p_quote and user_id=p_user and kind=p_kind for update;
  if not found or p_kind not in ('ip-operation','recovery-operation','device-operation') or request.data->>'serviceId' is distinct from p_service
    then raise exception 'Quote unavailable'; end if;
  if request.status='awaiting_funds' then
    if request.data->>'resumeSelection' is distinct from p_selection then raise exception 'Quote selection changed'; end if;
    if (request.data->>'expiresAt')::timestamptz<=clock_timestamp() then
      update public.panel_requests set status='requote' where id=p_quote;
      return jsonb_build_object('id',p_quote,'status','requote');
    end if;
  else
    begin
      return public.panel_confirm_infrastructure_v1(p_user,p_quote,p_kind,p_service,p_selection);
    exception when raise_exception then
      if sqlerrm<>'Insufficient available funds' then raise; end if;
    end;
  end if;
  missing_toman := greatest(0,
      coalesce((request.data->>'priceToman')::bigint,(request.data->>'costToman')::bigint,0)
      - public.panel_wallet_available_v1(p_user,'credit'));
  if p_authorize and request.status='quoted' then
    update public.panel_requests set status='awaiting_funds',
      data=data||jsonb_build_object('resumeSelection',p_selection,'resumeAuthorizedAt',clock_timestamp())
      where id=p_quote;
  end if;
  return jsonb_build_object('id',p_quote,
    'status',case when p_authorize or request.status='awaiting_funds' then 'awaiting_funds' else 'insufficient_funds' end,
    'shortfallToman',missing_toman,'expiresAt',request.data->'expiresAt');
end;
$$;

create or replace function public.panel_resume_funded_infrastructure_v1(p_quote uuid)
returns text language plpgsql security definer set search_path='' as $$
declare
  request public.panel_requests;
  owner_id uuid;
  receipt jsonb;
begin
  select user_id into owner_id from public.panel_requests where id=p_quote and status='awaiting_funds'
     and kind in ('ip-operation','recovery-operation','device-operation');
  if not found then return 'unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
  select * into request from public.panel_requests where id=p_quote and status='awaiting_funds' for update;
  if not found then return 'unavailable'; end if;
  if (request.data->>'expiresAt')::timestamptz<=clock_timestamp() then
    update public.panel_requests set status='requote' where id=p_quote;
    return 'requote';
  end if;
  begin
    update public.panel_requests set status='quoted' where id=p_quote;
    receipt := public.panel_confirm_infrastructure_v1(owner_id,p_quote,request.kind,
      request.data->>'serviceId',request.data->>'resumeSelection');
  exception when raise_exception then
    if sqlerrm='Insufficient available funds' then return 'awaiting_funds'; end if;
    update public.panel_requests set status='requote' where id=p_quote;
    return 'requote';
  end;
  insert into public.panel_notifications(user_id,title,body) values(owner_id,
    '{"fa":"درخواست پس از افزایش موجودی به صف اجرا رفت","en":"Funding restored and request queued"}',
    jsonb_build_object('fa','شناسه درخواست · '||p_quote::text,'en','Request ID · '||p_quote::text));
  return receipt->>'status';
end;
$$;

create or replace function public.panel_ready_funded_infrastructure_v1(p_limit integer)
returns table(id uuid) language sql stable security definer set search_path='' as $$
  select request.id from public.panel_requests request
  where request.status='awaiting_funds' and request.kind in ('ip-operation','recovery-operation','device-operation')
    and ((request.data->>'expiresAt')::timestamptz<=now()
      or public.panel_wallet_available_v1(request.user_id,'credit') >=
       coalesce((request.data->>'priceToman')::bigint,(request.data->>'costToman')::bigint,0))
  order by request.created_at,request.id
  limit greatest(0,least(coalesce(p_limit,12),25));
$$;

create or replace function public.panel_cancel_funded_infrastructure_v1(p_user uuid,p_quote uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  update public.panel_requests set status='cancelled'
    where id=p_quote and user_id=p_user and status='awaiting_funds'
      and kind in ('ip-operation','recovery-operation','device-operation');
  return found;
end;
$$;
