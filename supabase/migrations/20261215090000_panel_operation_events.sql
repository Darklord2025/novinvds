-- Use the existing request and notification centre. Do not copy provider data.
create function public.panel_operation_history_v1() returns trigger
language plpgsql set search_path='' as $$
declare history jsonb := '[]'::jsonb;
begin
  if tg_op='UPDATE' then
    history := coalesce(old.data->'deviceHistory','[]'::jsonb);
  end if;
  if tg_op='INSERT' or new.status is distinct from old.status then
    history := history || jsonb_build_array(jsonb_build_object('status',new.status,'at',clock_timestamp()));
  end if;
  new.data := jsonb_set(new.data,'{deviceHistory}',history);
  return new;
end $$;

create trigger panel_operation_history_v1 before insert or update on public.panel_requests
  for each row when (new.kind in ('ip-operation','recovery-operation'))
  execute function public.panel_operation_history_v1();

-- Completion and device/recovery errors already have inbox producers.
create function public.panel_operation_attention_v1() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  evt uuid := gen_random_uuid();
  label jsonb;
begin
  if new.status='awaiting_funds' then
    label := '{"fa":"درخواست در انتظار افزایش موجودی است","en":"Request awaiting funds"}';
  elsif new.status='requote' then
    label := '{"fa":"استعلام دوباره لازم است","en":"A new quote is required"}';
  elsif new.kind='ip-operation' and new.status='failed' then
    label := '{"fa":"عملیات IP ناموفق بود","en":"IP operation failed"}';
  elsif new.kind='ip-operation' and new.status='review-required' then
    label := '{"fa":"عملیات IP نیاز به بررسی دارد","en":"IP operation needs review"}';
  else return null;
  end if;

  if exists (select from public.panel_preferences where user_id=new.user_id and
    (data->>'inPanel'='false' or (new.status='awaiting_funds' and data->>'wallet'='false')))
    then return null; end if;
  insert into public.panel_notifications(user_id,title,body,event) values(
    new.user_id,label,
    jsonb_build_object('fa','شناسه درخواست · '||new.id::text,'en','Request ID · '||new.id::text),
    jsonb_build_object('eventId',evt,'userId',new.user_id,'accountId',new.user_id,
      'resourceId',coalesce(new.data->>'serviceId',new.id::text),'operationId',new.id,
      'correlationId',new.id,'timestamp',clock_timestamp(),'eventType',new.kind,
      'severity',case when new.status='failed' then 'error' else 'warning' end,
      'status',new.status,'messageKey',new.kind||'.'||new.status)
  );
  return null;
end $$;

create trigger panel_operation_attention_v1 after update of status on public.panel_requests
  for each row when (new.kind in ('ip-operation','recovery-operation','device-operation')
    and old.status is distinct from new.status)
  execute function public.panel_operation_attention_v1();
revoke all on function public.panel_operation_history_v1(),public.panel_operation_attention_v1()
  from public,anon,authenticated;
