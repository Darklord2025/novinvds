
-- Use wall-clock inactivity independently of Auth's JWT refresh and MFA grants.
create table public.panel_idle_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  minutes integer not null check (minutes between 5 and 180)
);

create table public.panel_idle_sessions (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  last_activity_at timestamptz not null,
  expired_at timestamptz
);

alter table public.panel_idle_preferences enable row level security;
alter table public.panel_idle_sessions enable row level security;
revoke all on public.panel_idle_preferences, public.panel_idle_sessions from public, anon, authenticated;

create table public.panel_idle_installation (
  singleton boolean primary key default true check (singleton),
  installed_at timestamptz not null default clock_timestamp()
);
insert into public.panel_idle_installation default values;
alter table public.panel_idle_installation enable row level security;
revoke all on public.panel_idle_installation from public, anon, authenticated;

create function public.panel_idle_state(
  p_user uuid, p_session uuid, p_touch boolean default false, p_minutes integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Existing sign-ins get one migration-time grace window, not a new window
  -- every time their token refreshes or the browser opens.
  v_installed_at timestamptz;
  v_started_at timestamptz;
  v_now timestamptz;
  v_minutes integer;
  v_last_activity timestamptz;
  v_expired_at timestamptz;
  v_deadline timestamptz;
begin
  if p_minutes is not null and p_minutes not between 5 and 180 then
    raise exception 'Invalid idle timeout';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('panel-idle:' || p_user::text, 0));
  select installed_at into strict v_installed_at from public.panel_idle_installation;
  select coalesce(s.created_at, v_installed_at) into v_started_at
    from auth.sessions s where s.id = p_session and s.user_id = p_user for key share;

  if not found then
    return jsonb_build_object('expired', true);
  end if;

  v_now := clock_timestamp();
  select minutes into v_minutes from public.panel_idle_preferences where user_id = p_user;
  v_minutes := coalesce(v_minutes, 60);
  insert into public.panel_idle_sessions(session_id, last_activity_at)
    values (p_session, greatest(v_started_at, v_installed_at))
    on conflict (session_id) do nothing;
  select last_activity_at, expired_at into v_last_activity, v_expired_at
    from public.panel_idle_sessions where session_id = p_session;

  v_deadline := v_last_activity + make_interval(mins => v_minutes);
  if v_expired_at is not null or v_now >= v_deadline then
    update public.panel_idle_sessions set expired_at = v_now
      where session_id = p_session and expired_at is null;
    return jsonb_build_object('expired', true);
  end if;

  if p_minutes is not null then
    -- A length increase must not revive another device's already idle session.
    update public.panel_idle_sessions idle set expired_at = v_now
      from auth.sessions s where s.id = idle.session_id and s.user_id = p_user
      and idle.expired_at is null
      and idle.last_activity_at + make_interval(mins => v_minutes) <= v_now;

    -- Also seal Auth sessions that have never opened the panel.
    insert into public.panel_idle_sessions(session_id, last_activity_at, expired_at)
      select s.id, greatest(coalesce(s.created_at, v_installed_at), v_installed_at), v_now
      from auth.sessions s where s.user_id = p_user
      and greatest(coalesce(s.created_at, v_installed_at), v_installed_at)
        + make_interval(mins => v_minutes) <= v_now
      on conflict (session_id) do nothing;

    insert into public.panel_idle_preferences(user_id, minutes) values (p_user, p_minutes)
      on conflict (user_id) do update set minutes = excluded.minutes;
    v_minutes := p_minutes;
  end if;

  if p_touch or p_minutes is not null then
    update public.panel_idle_sessions set last_activity_at = v_now where session_id = p_session;
    v_deadline := v_now + make_interval(mins => v_minutes);
  end if;

  return jsonb_build_object(
    'expired', false,
    'minutes', v_minutes,
    'remainingMs', (extract(epoch from (v_deadline - v_now)) * 1000)::bigint
  );
end;
$$;

revoke all on function public.panel_idle_state(uuid, uuid, boolean, integer) from public, anon, authenticated;
grant execute on function public.panel_idle_state(uuid, uuid, boolean, integer) to service_role;
