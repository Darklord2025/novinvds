create function public.panel_loyalty_header_v1(p_user uuid)
returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 with points as (
   select coalesce(sum(points),0) as balance,
          greatest(0,coalesce(sum(points) filter (
            where qualified_at>=now()-make_interval(days=>settings.qualifying_days)
          ),0)) as qualified
   from panel_loyalty_settings settings
   left join panel_loyalty_ledger l on l.user_id=p_user
 )
 select jsonb_build_object('balance',greatest(0,p.balance),'level',to_jsonb(lvl))
 from points p
 cross join lateral (
   select id,rank,threshold,title from panel_loyalty_levels
   where threshold<=p.qualified order by threshold desc limit 1
 ) lvl;
$$;
revoke all on function public.panel_loyalty_header_v1(uuid) from public,anon,authenticated;
grant execute on function public.panel_loyalty_header_v1(uuid) to service_role;
