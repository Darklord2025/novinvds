-- Serialize quote confirmation in the existing service request queue.
create function public.panel_confirm_infrastructure_v1(
  p_user uuid,p_quote uuid,p_kind text,p_service text,p_selection text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q public.panel_requests;
  target_id text;
  price bigint;
begin
  if p_kind not in ('ip-operation','recovery-operation') then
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
  price := coalesce((q.data->>'priceToman')::bigint,(q.data->>'costToman')::bigint,0);
  if price<0 or (price>0 and price>public.panel_wallet_available_v1(p_user,'credit')) then
    raise exception 'Insufficient available funds';
  end if;
  update public.panel_requests set status='pending',
    data=data||jsonb_build_object('selection',p_selection,'confirmedAt',clock_timestamp(),'heldToman',price) where id=q.id;
  return jsonb_build_object('id',q.id,'status','pending');
end;
$$;
revoke all on function public.panel_confirm_infrastructure_v1(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.panel_confirm_infrastructure_v1(uuid,uuid,text,text,text) to service_role;
