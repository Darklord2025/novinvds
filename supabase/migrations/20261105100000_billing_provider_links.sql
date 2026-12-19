-- Operator-verified identity bindings only. Customers cannot assign themselves a billing ID.
create table public.panel_billing_links (
 user_id uuid primary key references auth.users(id) on delete cascade,
 provider text not null check(provider='hostbill'),
 client_id text not null check(client_id ~ '^[1-9][0-9]{0,14}$'),
 verified_at timestamptz,
 evidence_reference text not null check(length(evidence_reference)>0),
 unique(provider,client_id)
);
alter table public.panel_billing_links enable row level security;
revoke all on public.panel_billing_links from anon,authenticated;
grant select,insert,update,delete on public.panel_billing_links to service_role;
