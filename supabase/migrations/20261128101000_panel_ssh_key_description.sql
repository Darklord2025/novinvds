alter table public.panel_ssh_keys
  add column description text not null default '' check (length(description)<=240);
