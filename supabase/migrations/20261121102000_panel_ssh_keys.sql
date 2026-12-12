create table public.panel_ssh_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null check (length(trim(label)) between 1 and 60),
  public_key text not null check (public_key ~ '^ssh-ed25519 [A-Za-z0-9+/]+={0,2}$'),
  fingerprint text not null check (fingerprint ~ '^SHA256:[A-Za-z0-9+/]{43}$'),
  created_at timestamptz not null default now(),
  unique (user_id, fingerprint)
);
alter table public.panel_ssh_keys enable row level security;
revoke all on public.panel_ssh_keys from public, anon, authenticated;
grant select, insert, delete on public.panel_ssh_keys to service_role;
