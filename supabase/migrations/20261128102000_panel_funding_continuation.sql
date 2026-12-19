-- Reuse the existing quote and credit balance after the customer opts in.
create function public.panel_infrastructure_funding_v1(
  p_user uuid,p_quote uuid,p_kind text,p_service text,p_selection text,p_authorize boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  request public.panel_requests;
  missing_toman bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  select * into request from public.panel_requests
    where id=p_quote and user_id=p_user and kind=p_kind for update;
  if not found or p_kind not in ('ip-operation','recovery-operation') or request.data->>'serviceId' is distinct from p_service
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

create function public.panel_resume_funded_infrastructure_v1(p_quote uuid)
returns text language plpgsql security definer set search_path='' as $$
declare
  request public.panel_requests;
  owner_id uuid;
  receipt jsonb;
begin
  select user_id into owner_id from public.panel_requests where id=p_quote and status='awaiting_funds'
     and kind in ('ip-operation','recovery-operation');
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

create function public.panel_ready_funded_infrastructure_v1(p_limit integer)
returns table(id uuid) language sql stable security definer set search_path='' as $$
  select request.id from public.panel_requests request
  where request.status='awaiting_funds' and request.kind in ('ip-operation','recovery-operation')
    and ((request.data->>'expiresAt')::timestamptz<=now()
      or public.panel_wallet_available_v1(request.user_id,'credit') >=
       coalesce((request.data->>'priceToman')::bigint,(request.data->>'costToman')::bigint,0))
  order by request.created_at,request.id
  limit greatest(0,least(coalesce(p_limit,12),25));
$$;

create function public.panel_cancel_funded_infrastructure_v1(p_user uuid,p_quote uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  update public.panel_requests set status='cancelled'
    where id=p_quote and user_id=p_user and status='awaiting_funds'
      and kind in ('ip-operation','recovery-operation');
  return found;
end;
$$;

revoke all on function public.panel_infrastructure_funding_v1(uuid,uuid,text,text,text,boolean),
 public.panel_resume_funded_infrastructure_v1(uuid),public.panel_ready_funded_infrastructure_v1(integer),
 public.panel_cancel_funded_infrastructure_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.panel_infrastructure_funding_v1(uuid,uuid,text,text,text,boolean),
 public.panel_resume_funded_infrastructure_v1(uuid),public.panel_ready_funded_infrastructure_v1(integer),
 public.panel_cancel_funded_infrastructure_v1(uuid,uuid) to service_role;
