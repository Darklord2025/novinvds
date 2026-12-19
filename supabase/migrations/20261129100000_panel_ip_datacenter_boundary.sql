-- Revalidate legacy quotes before reserving funds or agreeing to resume them.
create function public.panel_assert_ip_datacenter_v1() returns trigger
language plpgsql set search_path='' as $$
declare
  source_identity jsonb := new.data->'sourceIdentity';
  target_identity jsonb := new.data->'targetIdentity';
begin
  if new.status in ('pending','awaiting_funds')
    and (tg_op='INSERT' or new.status is distinct from old.status)
    and new.kind='ip-operation' and new.data->>'mode'='reassign'
    and (
      nullif(new.data->>'targetId','') is null
      or nullif(source_identity->>'providerId','') is null
      or nullif(source_identity->>'datacenterId','') is null
      or nullif(source_identity->>'providerServerId','') is null
      or nullif(target_identity->>'providerServerId','') is null
      or source_identity->>'providerServerId'=target_identity->>'providerServerId'
      or source_identity->>'providerId' is distinct from target_identity->>'providerId'
      or source_identity->>'datacenterId' is distinct from target_identity->>'datacenterId'
      or source_identity->>'networkScopeId' is distinct from target_identity->>'networkScopeId'
    )
    then raise exception 'IP reassignment requires the same verified provider, datacenter and compatible network';
  end if;
  return new;
end;
$$;
create trigger panel_enforce_ip_datacenter_v1
  before insert or update on public.panel_requests
  for each row execute function public.panel_assert_ip_datacenter_v1();
revoke all on function public.panel_assert_ip_datacenter_v1() from public,anon,authenticated;
