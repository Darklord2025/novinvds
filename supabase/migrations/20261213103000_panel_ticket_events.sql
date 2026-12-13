-- Ticket changes feed the existing inbox. Never copy subjects, messages or files.
create function public.panel_ticket_notice_v1() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  topic text;
  label jsonb;
  evt uuid := gen_random_uuid();
  who text;
begin
  if tg_op = 'INSERT' then
    -- A transfer ticket with files is linked in a second statement. Check the
    -- final row at commit so the existing billing notification remains unique.
    if not exists (
      select 1 from panel_tickets where id=new.id and user_id=new.user_id
      and commission_transfer_id is null
    ) then return null; end if;
    topic := 'created';
    label := '{"fa":"تیکت ثبت شد","en":"Ticket created"}';
  elsif new.status='closed' and old.status is distinct from new.status then
    topic := 'closed';
    label := '{"fa":"تیکت بسته شد","en":"Ticket closed"}';
  elsif jsonb_typeof(new.messages)='array' and jsonb_typeof(old.messages)='array'
    and jsonb_array_length(new.messages)>jsonb_array_length(old.messages) then
    who := new.messages->-1->>'sender';
    if who='support' then
      topic := 'support_reply';
      label := '{"fa":"پشتیبانی به تیکت پاسخ داد","en":"Support replied to your ticket"}';
    elsif who='customer' then
      topic := 'customer_reply';
      label := '{"fa":"پاسخ شما ثبت شد","en":"Your reply was recorded"}';
    else return null;
    end if;
  elsif old.status is distinct from new.status then
    topic := 'status_changed';
    label := '{"fa":"وضعیت تیکت تغییر کرد","en":"Ticket status changed"}';
  else return null;
  end if;
  if exists (
    select 1 from panel_preferences where user_id=new.user_id
      and (data->>'inPanel'='false' or data->>'ticket'='false')
  ) then return null; end if;

  insert into panel_notifications(user_id,title,body,event) values(
    new.user_id,label,
    jsonb_build_object('fa','تیکت شماره '||translate(new.number::text,'0123456789','۰۱۲۳۴۵۶۷۸۹'),
                       'en','Ticket #'||new.number),
    jsonb_build_object('eventId',evt,'userId',new.user_id,'accountId',new.user_id,
      'resourceId',new.id,'operationId',evt,'correlationId',new.id,'timestamp',now(),
      'severity','info','eventType','ticket','status',new.status,'messageKey','ticket.'||topic)
  );
  return null;
end $$;

revoke all on function public.panel_ticket_notice_v1() from public,anon,authenticated;
create constraint trigger ticket_created_notice after insert on public.panel_tickets
  deferrable initially deferred for each row execute function public.panel_ticket_notice_v1();
create trigger ticket_changed_notice after update of messages,status on public.panel_tickets
  for each row execute function public.panel_ticket_notice_v1();
