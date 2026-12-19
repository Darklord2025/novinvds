-- Shared billing ticket path, including tickets created through the attachment RPC.
-- The message can change. The account and debt link cannot.
create function public.panel_ticket_debt_guard_v1() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  charge public.panel_debts_v1%rowtype;
begin
  if tg_op='UPDATE' and old.context->>'debtId' is distinct from new.context->>'debtId' then
    raise exception 'Debt link cannot be changed';
  end if;
  if new.context->>'debtId' is null and new.context->>'issueId' is distinct from 'debt-review' then
    return new;
  end if;
  if new.department is distinct from 'billing' or new.context->>'issueId' is distinct from 'debt-review'
      or new.context->>'serviceCategory' is distinct from 'general'
      or new.commission_transfer_id is not null or new.context->>'resourceId' is not null then
    raise exception 'Invalid debt review';
  end if;
  select * into charge from public.panel_debts_v1
    where id=(new.context->>'debtId')::uuid and user_id=new.user_id;
  if not found or (new.invoice_id is not null and charge.invoice_id is distinct from new.invoice_id) then
    raise exception 'Charge unavailable';
  end if;
  new.context:=jsonb_build_object('issueId','debt-review','serviceCategory','general',
    'debtId',charge.id,'debtServiceId',charge.service_id);
  return new;
end $$;

revoke all on function public.panel_ticket_debt_guard_v1() from public,anon,authenticated;
create trigger panel_ticket_debt_guard_v1 before insert or update of context,user_id,department,invoice_id,commission_transfer_id
  on public.panel_tickets for each row execute function public.panel_ticket_debt_guard_v1();
