create table public.panel_wallet_alert_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  below_threshold boolean not null default false,
  budget_notified_month date
);
alter table public.panel_wallet_alert_state enable row level security;
revoke all on public.panel_wallet_alert_state from public,anon,authenticated;

create function public.panel_wallet_alerts_v1(p_user uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  prefs jsonb := coalesce((select data from public.panel_preferences where user_id=p_user),'{}'::jsonb);
  threshold bigint := 100000;
  budget bigint := 0;
  available bigint;
  spent bigint;
  month_start timestamp := date_trunc('month',now() at time zone 'Asia/Tehran');
  below boolean;
  over_budget boolean;
  state public.panel_wallet_alert_state;
begin
  if coalesce(prefs->>'thresholdToman','') ~ '^[0-9]{1,15}$' then threshold := (prefs->>'thresholdToman')::bigint; end if;
  if coalesce(prefs->>'monthlyBudgetToman','') ~ '^[0-9]{1,15}$' then budget := (prefs->>'monthlyBudgetToman')::bigint; end if;
  available := public.panel_wallet_available_v1(p_user,'credit');
  select coalesce(sum(-amount_toman::numeric),0)::bigint into spent
    from public.panel_ledger where user_id=p_user and wallet_kind='credit' and status='confirmed'
    and category not in ('withdraw','commission-transfer')
    and amount_toman<0 and at>=(month_start at time zone 'Asia/Tehran')
    and at<((month_start+interval '1 month') at time zone 'Asia/Tehran');
  below := threshold>0 and available<threshold;
  over_budget := budget>0 and spent>=budget;
  if prefs->>'wallet'='true' and prefs->>'inPanel'='true' then
    insert into public.panel_wallet_alert_state(user_id) values(p_user) on conflict do nothing;
    select * into state from public.panel_wallet_alert_state where user_id=p_user for update;
    if below and not state.below_threshold then
      insert into public.panel_notifications(user_id,title,body) values(p_user,
        '{"fa":"هشدار موجودی کیف پول","en":"Low wallet balance"}',
        '{"fa":"موجودی قابل استفاده کمتر از آستانهٔ تنظیم‌شده است.","en":"Available wallet credit is below your configured threshold."}');
    end if;
    if over_budget and state.budget_notified_month is distinct from month_start::date then
      insert into public.panel_notifications(user_id,title,body) values(p_user,
        '{"fa":"هشدار بودجهٔ ماهانه","en":"Monthly wallet budget reached"}',
        '{"fa":"هزینه‌های تأییدشدهٔ کیف پول به بودجهٔ این ماه رسیده است.","en":"Confirmed wallet spending has reached this month’s budget."}');
      state.budget_notified_month := month_start::date;
    end if;
    if state.below_threshold<>below or (over_budget and state.budget_notified_month=month_start::date) then
      update public.panel_wallet_alert_state set below_threshold=below,budget_notified_month=state.budget_notified_month
        where user_id=p_user and (below_threshold,budget_notified_month) is distinct from (below,state.budget_notified_month);
    end if;
  elsif not below then
    update public.panel_wallet_alert_state set below_threshold=false where user_id=p_user and below_threshold;
  end if;
  return jsonb_build_object('belowThreshold',below,'monthlyBudgetReached',over_budget,'monthlySpendingToman',spent);
end;
$$;
revoke all on function public.panel_wallet_alerts_v1(uuid) from public,anon,authenticated;
grant execute on function public.panel_wallet_alerts_v1(uuid) to service_role;
