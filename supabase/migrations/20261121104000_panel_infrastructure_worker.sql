-- Include queued operations in the same credit-wallet reservation balance.
create or replace function public.panel_wallet_reserved_v1(p_user uuid,p_wallet text) returns bigint
language sql stable set search_path=public,pg_temp as $$
 select coalesce(sum(case when kind='withdraw' then (data->>'amountToman')::bigint
                          else (data->>'heldToman')::bigint end),0)::bigint
 from panel_requests
 where user_id=p_user and ((kind='withdraw' and status in ('pending','approved')
       and coalesce(data->>'walletKind','credit')=p_wallet)
   or (p_wallet='credit' and kind in ('ip-operation','recovery-operation')
       and status in ('pending','processing','provider-pending','review-required')));
$$;

create index panel_infrastructure_queue_v1 on public.panel_requests(created_at)
  where kind in ('ip-operation','recovery-operation') and status in ('pending','processing','provider-pending');

create function public.panel_claim_infrastructure_v1(p_limit integer default 4)
returns setof public.panel_requests
language plpgsql security definer set search_path='' as $$
declare
  q public.panel_requests;
  prior_attempts integer;
  v_now timestamptz := clock_timestamp();
begin
  for q in select * from public.panel_requests
    where kind in ('ip-operation','recovery-operation')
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

create function public.panel_finish_infrastructure_v1(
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
    and kind in ('ip-operation','recovery-operation');
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
  select * into q from public.panel_requests where id=p_job and status='processing'
    and data->>'lease' = p_lease::text for update;
  if not found then return false; end if;

  cost := coalesce((q.data->>'heldToman')::bigint,0);
  if p_outcome='completed' then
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
  return true;
end;
$$;

revoke all on function public.panel_claim_infrastructure_v1(integer),
  public.panel_finish_infrastructure_v1(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.panel_claim_infrastructure_v1(integer),
  public.panel_finish_infrastructure_v1(uuid,uuid,text,text,text) to service_role;
