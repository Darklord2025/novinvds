alter table public.panel_security add column dormant_days integer not null default 30
  check (dormant_days between 30 and 180);

create function public.panel_dormancy_policy_v1(p_user uuid,p_days integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  chosen integer;
begin
  if p_days is not null then
    if p_days not between 30 and 180 then raise exception 'Invalid account dormancy period'; end if;
    insert into public.panel_security as security(user_id,dormant_days) values(p_user,p_days)
      on conflict (user_id) do update set dormant_days=excluded.dormant_days
      where security.dormant_days is distinct from excluded.dormant_days;
    if found then
      insert into public.panel_requests(user_id,kind,status,data)
        values(p_user,'dormancy-policy','completed',jsonb_build_object('days',p_days));
    end if;
  end if;
  select dormant_days into chosen from public.panel_security where user_id=p_user;
  return jsonb_build_object('days',coalesce(chosen,30),'enforced',false);
end;
$$;
revoke all on function public.panel_dormancy_policy_v1(uuid,integer) from public,anon,authenticated;
grant execute on function public.panel_dormancy_policy_v1(uuid,integer) to service_role;
