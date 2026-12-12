-- Extend the current notification centre without copying key material or credentials.
create function public.panel_security_notice_v1() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid; evt uuid:=gen_random_uuid(); topic text; label jsonb; resource uuid;
begin
 if tg_table_name='panel_security' then
  u:=new.user_id;resource:=u;
  if tg_op='UPDATE' and old.email_enabled=new.email_enabled then return new;end if;
  if tg_op='INSERT' and not new.email_enabled then return new;end if;
  topic:=case when new.email_enabled then 'email.enabled' else 'email.disabled' end;
  label:=case when new.email_enabled then '{"fa":"تأیید دومرحله‌ای ایمیل فعال شد","en":"Email verification enabled"}'::jsonb
    else '{"fa":"تأیید دومرحله‌ای ایمیل غیرفعال شد","en":"Email verification disabled"}'::jsonb end;
 elsif tg_op='INSERT' then
  u:=new.user_id;resource:=new.id;topic:='ssh.added';label:='{"fa":"کلید SSH به حساب اضافه شد","en":"SSH key added"}';
 else
  u:=old.user_id;resource:=old.id;topic:='ssh.removed';label:='{"fa":"کلید SSH از حساب حذف شد","en":"SSH key removed"}';
  if not exists(select from auth.users where id=u) then return old;end if;
 end if;
 insert into panel_notifications(user_id,title,body,important,event) values(u,label,
 '{"fa":"اگر این تغییر را انجام نداده‌اید، نشست‌ها را بررسی کنید و به پشتیبانی اطلاع دهید.","en":"If you did not make this change, review your sessions and contact support."}',true,
 jsonb_build_object('eventId',evt,'userId',u,'accountId',u,'resourceId',resource,'operationId',evt,'correlationId',evt,
 'timestamp',now(),'severity','security','eventType','security','status','completed','messageKey',topic));
 return null;
end $$;
create trigger notice_ssh after insert or delete on panel_ssh_keys for each row execute function panel_security_notice_v1();
create trigger notice_email after insert or update of email_enabled on panel_security for each row execute function panel_security_notice_v1();
revoke all on function panel_security_notice_v1() from public,anon,authenticated;

create function public.panel_notice_envelope_v1() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.user_id is not null and new.event is null then
 new.event:=jsonb_build_object('eventId',new.id,'userId',new.user_id,'accountId',new.user_id,'resourceId',new.id,
 'operationId',new.id,'correlationId',new.id,'timestamp',new.created_at,'severity',case when new.important then 'warning' else 'info' end,
 'eventType','notification','status','recorded','messageKey','panel.notice');
 end if;
 return new;
end $$;
create trigger notice_envelope before insert on panel_notifications for each row execute function panel_notice_envelope_v1();
revoke all on function panel_notice_envelope_v1() from public,anon,authenticated;
