create table public.panel_updates(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('service','feature','offer','maintenance','urgent','guide')),
 title jsonb not null check(jsonb_typeof(title)='object' and title ?& array['fa','en']),
 body jsonb not null check(jsonb_typeof(body)='object' and body ?& array['fa','en']),
 href text check(href is null or (length(href)<=1000 and (href ~ '^/[^/]' or href ~ '^https://[^/]+'))),
 important boolean not null default false,
 priority integer not null default 0 check(priority between 0 and 100),
 state text not null default 'draft' check(state in ('draft','published','archived')),
 publish_at timestamptz not null default now(),
 expires_at timestamptz check(expires_at is null or expires_at>publish_at),
 created_at timestamptz not null default now()
);
alter table public.panel_updates enable row level security;
revoke all on public.panel_updates from public,anon,authenticated;
grant select,insert,update on public.panel_updates to service_role;
create index panel_updates_publication on public.panel_updates(state,publish_at);
create function public.panel_live_updates()
returns setof public.panel_updates language sql stable security definer set search_path=public,pg_temp as $$
 select * from panel_updates where state='published' and publish_at<=now() and (expires_at is null or expires_at>now())
 order by (important or kind='urgent') desc,priority desc,publish_at desc,id limit 8;
$$;
revoke all on function public.panel_live_updates() from public,anon,authenticated;
grant execute on function public.panel_live_updates() to service_role;
