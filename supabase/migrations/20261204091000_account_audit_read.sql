-- A redacted read of the authentication system's own records.
create function public.panel_account_audit_v1(p_user uuid,p_current uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare history jsonb:='[]'; sessions_list jsonb; source_present boolean;
begin
 if not exists(select 1 from auth.sessions where user_id=p_user and id=p_current) then raise exception 'Session unavailable'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('current',session_id=p_current,'at',created_at,'lastActivity',last_activity_at,
   'browser',case when agent ilike '%Edg/%' then 'Edge' when agent ilike '%Firefox/%' then 'Firefox' when agent ilike '%Chrome/%' then 'Chrome' when agent ilike '%Safari/%' then 'Safari' end,
   'network',case when ip is not null then network(set_masklen(ip,case when family(ip)=4 then 24 else 48 end))::text end)
   order by created_at desc),'[]') into sessions_list
 from (select s.id session_id,s.created_at,i.last_activity_at,to_jsonb(s)->>'user_agent' agent,nullif(to_jsonb(s)->>'ip','')::inet ip
   from auth.sessions s left join public.panel_idle_sessions i on i.session_id=s.id left join public.panel_idle_preferences p on p.user_id=s.user_id
   where s.user_id=p_user and i.expired_at is null and (i.last_activity_at is null or i.last_activity_at+make_interval(mins=>coalesce(p.minutes,60))>now())
   and coalesce((to_jsonb(s)->>'not_after')::timestamptz,'infinity')>now()
   order by s.created_at desc limit 25) owned;
 source_present:=to_regclass('auth.audit_log_entries') is not null;
 if source_present then
  select coalesce(jsonb_agg(jsonb_build_object('at',created_at,'action',action,'outcome',outcome) order by created_at desc),'[]') into history
   from (select created_at,payload->>'action' action,case when payload->>'result' in ('success','failure') then payload->>'result' end outcome
    from auth.audit_log_entries where payload->>'actor_id'=p_user::text and payload->>'action' in
    ('login','logout','token_revoked','mfa_code_login','verification_attempted','challenge_created','factor_unenrolled','user_updated_password')
    order by created_at desc limit 50) owned;
 end if;
 return jsonb_build_object('events',history,'sourcePresent',source_present,'sessions',sessions_list);
end $$;
revoke all on function public.panel_account_audit_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.panel_account_audit_v1(uuid,uuid) to service_role;
