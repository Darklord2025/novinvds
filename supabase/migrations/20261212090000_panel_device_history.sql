-- Keep a redacted transition history on the existing device job; never capture
-- provider payloads, key material, Cloud-Init data or console session URLs.
create function public.panel_device_history_v1() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  history jsonb := '[]'::jsonb;
  op text := new.data #>> '{request,operation}';
begin
  if tg_op='UPDATE' then
    history := coalesce(old.data->'deviceHistory','[]'::jsonb);
    if old.data->'request' is distinct from new.data->'request'
      or old.data->'configurationTarget' is distinct from new.data->'configurationTarget'
      or old.data->'cloneName' is distinct from new.data->'cloneName'
      or old.data->'sourceIdentity' is distinct from new.data->'sourceIdentity'
      or old.user_id is distinct from new.user_id then
      raise exception 'Device request identity changed';
    end if;
  end if;
  if new.status='awaiting_funds' and (op='delete-drive' or (op='configure-vm'
      and (new.data #>> '{request,change}' in ('delete-vm','rebuild','app-remove')
        or (new.data #>> '{request,change}'='network-interface'
          and new.data #>> '{configurationTarget,action}' is distinct from 'connect')))) then
    raise exception 'Destructive operations require fresh confirmation';
  end if;
  if tg_op='INSERT' or new.status is distinct from old.status then
    history := history || jsonb_build_array(jsonb_build_object('status',new.status,'at',clock_timestamp()));
  end if;
  new.data := jsonb_set(new.data,'{deviceHistory}',history);
  return new;
end $$;
revoke all on function public.panel_device_history_v1() from public,anon,authenticated;
create trigger panel_device_history_v1 before insert or update on public.panel_requests
for each row when (new.kind='device-operation') execute function public.panel_device_history_v1();
