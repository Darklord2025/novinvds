create table public.panel_calendar_events (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(btrim(title)) between 1 and 120),
 event_at timestamptz not null,
 remind_at timestamptz check(remind_at<=event_at),
 completed_at timestamptz,
 notified_at timestamptz,
 created_at timestamptz not null default now()
);
create index panel_calendar_owner_time on public.panel_calendar_events(user_id,event_at,id);
create index panel_calendar_due on public.panel_calendar_events(remind_at,id)
 where remind_at is not null and completed_at is null and notified_at is null;
alter table public.panel_calendar_events enable row level security;
revoke all on public.panel_calendar_events from public,anon,authenticated;
grant select,insert on public.panel_calendar_events to service_role;

create function public.panel_complete_calendar_event_v1(p_user uuid,p_event uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update panel_calendar_events set completed_at=coalesce(completed_at,now()) where id=p_event and user_id=p_user;
 return found;
end $$;

-- Call periodically from the trusted database scheduler. Claim and notification
-- commit together so overlapping jobs or a retry cannot send a second notice.
create function public.panel_emit_due_calendar_v1()
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare sent integer;
begin
 with due as (
   select id from panel_calendar_events
   where remind_at<=now() and completed_at is null and notified_at is null
   order by remind_at,id limit 100 for update skip locked
 ), claimed as (
   update panel_calendar_events e set notified_at=now() from due where e.id=due.id
   returning e.user_id,e.title
 )
 insert into panel_notifications(user_id,title,body)
 select user_id,jsonb_build_object('fa','یادآور تقویم','en','Calendar reminder'),
   jsonb_build_object('fa',title,'en',title) from claimed;
 get diagnostics sent=row_count;
 return sent;
end $$;

revoke all on function public.panel_complete_calendar_event_v1(uuid,uuid),public.panel_emit_due_calendar_v1()
 from public,anon,authenticated;
grant execute on function public.panel_complete_calendar_event_v1(uuid,uuid),public.panel_emit_due_calendar_v1() to service_role;

-- pg_cron is optional in local and Staging projects; the function above is the
-- scheduler entry point when the extension is managed outside migrations.
do $$
begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
   execute 'select cron.schedule($1,$2,$3)' using 'novinvds-calendar-reminders','* * * * *',
     'select public.panel_emit_due_calendar_v1()';
 end if;
end $$;
