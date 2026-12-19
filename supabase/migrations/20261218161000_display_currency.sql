-- Keep other preferences and accounting amounts independent of display changes.
alter table public.panel_preferences
  add column if not exists display_currency text
  check (display_currency in ('TOMAN','USD'));
