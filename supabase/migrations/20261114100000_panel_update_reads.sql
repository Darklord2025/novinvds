create table public.panel_update_reads (
 user_id uuid not null references auth.users(id) on delete cascade,
 update_id uuid not null references public.panel_updates(id) on delete cascade,
 read_at timestamptz not null default now(),
 primary key(user_id,update_id)
);
alter table public.panel_update_reads enable row level security;
revoke all on public.panel_update_reads from public,anon,authenticated;
grant select on public.panel_update_reads to service_role;

create function public.panel_mark_update_read_v1(p_user uuid,p_update uuid) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not exists(select 1 from panel_live_updates() where id=p_update) then return false; end if;
 insert into panel_update_reads(user_id,update_id) values (p_user,p_update)
   on conflict(user_id,update_id) do nothing;
 return true;
end $$;
revoke all on function public.panel_mark_update_read_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.panel_mark_update_read_v1(uuid,uuid) to service_role;
