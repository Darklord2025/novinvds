-- Validate transitions on the existing queue. The wallet lock is already held
-- by panel_confirm_infrastructure_v1 and panel_finish_infrastructure_v1. An
-- exception at completion rolls back the ledger write in that same transaction.
create function public.panel_recovery_guard_v1() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  op text := new.data #>> '{request,operation}';
  product text := new.data #>> '{request,kind}';
  result_id text := new.data->>'operationResult';
begin
  if new.user_id is distinct from old.user_id or new.kind is distinct from old.kind
     or new.data->'request' is distinct from old.data->'request'
     or new.data->'sourceIdentity' is distinct from old.data->'sourceIdentity'
     or new.data->'priceToman' is distinct from old.data->'priceToman'
     or new.data->'providerQuoteId' is distinct from old.data->'providerQuoteId'
     or new.data->'serviceId' is distinct from old.data->'serviceId' then
    raise exception 'Recovery quote changed';
  end if;
  if new.status is not distinct from old.status then return new; end if;
  if op in ('delete','restore') and (new.status='awaiting_funds'
      or (new.status='pending' and (new.data ? 'resumeAuthorizedAt' or new.data->>'recoveryContract' is distinct from '1'))) then
    raise exception 'Destructive recovery requires fresh confirmation';
  end if;
  if new.status='pending' then
    if product is null or product not in ('backup','snapshot') or product is distinct from new.data->>'selection' then
      raise exception 'Recovery product mismatch';
    end if;
    if exists(select from public.panel_requests r where r.user_id=new.user_id and r.kind='recovery-operation'
      and r.id<>new.id and r.data->>'serviceId'=new.data->>'serviceId'
      and r.status in ('pending','processing','provider-pending','review-required')) then
      raise exception 'A recovery request is already in progress';
    end if;
    new.data := new.data || '{"revalidationRequired":true}'::jsonb;
  end if;
  if new.status='completed' and op in ('create','promote') then
    if result_id is null or result_id !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$'
       or (op='promote' and (product is distinct from 'snapshot' or result_id=new.data #>> '{request,pointId}')) then
      raise exception 'Invalid recovery result';
    end if;
    if exists(select from public.panel_requests r where r.user_id=new.user_id and r.kind='recovery-operation'
      and r.id<>new.id and r.status='completed' and r.data->>'operationResult'=result_id
      and r.data #>> '{request,kind}'=product and r.data #>> '{request,operation}'=op
      and r.data #>> '{sourceIdentity,providerId}'=new.data #>> '{sourceIdentity,providerId}'
      and r.data #>> '{sourceIdentity,datacenterId}'=new.data #>> '{sourceIdentity,datacenterId}'
      and r.data #>> '{sourceIdentity,providerServerId}'=new.data #>> '{sourceIdentity,providerServerId}') then
      raise exception 'Recovery result already billed';
    end if;
  end if;
  if new.status in ('failed','review-required') then
    insert into public.panel_notifications(user_id,title,body)
      values(new.user_id,'{"fa":"درخواست بازیابی نیاز به پیگیری دارد","en":"Recovery request needs attention"}',
        jsonb_build_object('fa','شناسه درخواست · '||new.id::text,'en','Request ID · '||new.id::text));
  end if;
  return new;
end $$;
revoke all on function public.panel_recovery_guard_v1() from public,anon,authenticated;
create trigger panel_recovery_guard_v1 before update on public.panel_requests
for each row when (old.kind='recovery-operation') execute function public.panel_recovery_guard_v1();
