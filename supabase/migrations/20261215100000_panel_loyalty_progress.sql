-- Read the existing ledger in the same snapshot as the level and balance.
-- No new earning rules, wallet postings, or client access to ledger rows.
create function public.panel_loyalty_progress_v1(p_user uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  with account as (
    select public.panel_loyalty_snapshot(p_user) as club
  ), counts as (
    select entry.event, count(*) as verified_count, sum(entry.points) as earned
    from public.panel_loyalty_ledger entry cross join account
    where entry.user_id=p_user and entry.type='earn'
      and entry.qualified_at>=now()-make_interval(days=>(account.club->>'qualifyingDays')::int)
      and not exists(select from public.panel_loyalty_ledger undo
        where undo.reverses=entry.id and undo.user_id=p_user and undo.type='reversal')
    group by entry.event
  )
  select club || jsonb_build_object(
    'tiers',(select jsonb_agg(to_jsonb(t) order by t.threshold) from public.panel_loyalty_levels t),
    'rules',coalesce((select jsonb_agg(to_jsonb(r)||jsonb_build_object(
      'verifiedCount',coalesce(c.verified_count,0),'earned',coalesce(c.earned,0)) order by r.event)
      from public.panel_loyalty_rules r left join counts c on r.event=c.event where r.active),'[]'::jsonb)
  ) from account;
$$;
revoke all on function public.panel_loyalty_progress_v1(uuid) from public,anon,authenticated;
grant execute on function public.panel_loyalty_progress_v1(uuid) to service_role;
