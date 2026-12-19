-- Aggregates and page use a single statement snapshot. Caller must pass the
-- existing billing staff check in panel-action. No access from browser roles.
create index panel_debt_queue_due_v1 on public.panel_debts_v1(due_at,id) where outstanding>0;
create index panel_debt_queue_owner_v1 on public.panel_debts_v1(user_id,due_at) where outstanding>0;
create function public.panel_debt_queue_v1(p_search text,p_filter text,p_offset integer)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if p_offset is null or p_offset<0 or p_search is null or length(p_search)>128
 or p_filter is null or p_filter not in ('all','overdue','warning','suspended','restricted','locked') then
   raise exception 'Invalid debt filter';
 end if;
 return (
   with matched as materialized (
    select d.id,d.user_id,d.service_id,d.kind,d.resource_id,d.outstanding,d.daily_rate,d.due_at,
     greatest(0,floor(extract(epoch from now()-d.due_at)/86400))::int late_days,
     case when d.final_at<=now() and trim(d.final_ref)<>'' then 'final'
          when d.warning_at<=now() and trim(d.warning_ref)<>'' then 'sent' else 'unknown' end warning,
     case when i.verified_at<=now() then i.data->>'status' end service_status
    from panel_debts_v1 d join panel_inventory i on i.id=d.service_id and i.user_id=d.user_id
    where d.outstanding>0 and (p_search='' or strpos(lower(concat_ws(' ',d.user_id,d.service_id,d.kind,d.resource_id,d.id,d.invoice_id)),lower(p_search))>0)
   ), accounts as materialized (
    select user_id,panel_credit_state_v1(user_id)->>'status' as account_status
    from (select distinct user_id from matched) u
   ), results as materialized (
    select m.*,a.account_status from matched m join accounts a using(user_id)
    where case p_filter
      when 'overdue' then m.due_at<now()
      when 'suspended' then m.service_status='suspended'
      when 'warning' then m.warning='unknown'
      when 'restricted' then a.account_status in ('RESTRICTED','FINANCIAL_LOCKED')
      when 'locked' then a.account_status='FINANCIAL_LOCKED'
      else true end
   ), page_rows as (
     select * from results order by due_at,id limit 40 offset p_offset
   )
   select jsonb_build_object('total',count(*),'accounts',count(distinct user_id),
    'outstanding',coalesce(sum(outstanding),0),'overdue',coalesce(sum(outstanding) filter(where due_at<now()),0),
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by due_at,id) from page_rows r),'[]'::jsonb))
   from results
 );
end $$;
revoke all on function panel_debt_queue_v1(text,text,integer) from public,anon,authenticated;
grant execute on function panel_debt_queue_v1(text,text,integer) to service_role;
