alter table public.panel_tickets add column commission_transfer_id uuid,
 add constraint panel_ticket_commission_transfer_topic check (
   (commission_transfer_id is not null) = (coalesce(context->>'issueId','')='commission-transfer-followup')
   and (commission_transfer_id is null or (department='billing' and invoice_id is null))
 ),
 add constraint panel_ticket_commission_transfer_owner foreign key(user_id,commission_transfer_id)
   references public.panel_commission_transfers(user_id,id);
create index panel_ticket_commission_transfer_idx
 on public.panel_tickets(user_id,commission_transfer_id,number desc) where commission_transfer_id is not null;

create function public.panel_create_commission_transfer_ticket_v1(
 p_user uuid,p_transfer uuid,p_subject text,p_body text,p_reference uuid,
 p_confirm_duplicate uuid,p_batch uuid,p_files jsonb
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
 row_id uuid;
 open_ticket uuid;
 ticket_number bigint;
 ticket_context constant jsonb:='{"issueId":"commission-transfer-followup","serviceCategory":"general"}';
begin
 if length(btrim(coalesce(p_subject,''))) not between 3 and 200
   or length(btrim(coalesce(p_body,''))) not between 5 and 12000
   then raise exception 'Complete ticket details'; end if;

 -- Serializes follow-up creation for this transfer without moving any money.
 perform 1 from panel_commission_transfers where id=p_transfer and user_id=p_user for update;
 if not found then raise exception 'Transfer unavailable'; end if;

 select id into open_ticket from panel_tickets where user_id=p_user
   and commission_transfer_id=p_transfer and status in ('open','answered') order by number desc limit 1;
 if open_ticket is not null and open_ticket is distinct from p_confirm_duplicate
   then raise exception 'An open ticket already exists for this transfer' using errcode='PT409'; end if;
 if p_reference is not null and not exists (
   select 1 from panel_tickets where id=p_reference and user_id=p_user
 ) then raise exception 'Reference ticket unavailable'; end if;

 if p_batch is null then
   insert into panel_tickets(user_id,subject,department,context,reference_ticket_id,commission_transfer_id,messages)
     values(p_user,p_subject,'billing',ticket_context,p_reference,p_transfer,
       jsonb_build_array(jsonb_build_object('body',p_body,'at',now(),'sender','customer')))
     returning id,number into row_id,ticket_number;
 else
   row_id:=panel_ticket_write_with_files(p_user,p_batch,null,p_subject,'billing','{}',p_reference,p_body,p_files);
   update panel_tickets set commission_transfer_id=p_transfer,context=ticket_context where id=row_id and user_id=p_user
     returning number into ticket_number;
 end if;
 insert into panel_notifications(user_id,title,body) values(p_user,
   jsonb_build_object('fa','درخواست پیگیری انتقال ثبت شد','en','Transfer follow-up submitted'),
   jsonb_build_object('fa','درخواست شما با تیکت شماره '||ticket_number||' به امور مالی ارسال شد.',
                      'en','Your request was sent to Billing as ticket #'||ticket_number||'.'));
 return row_id;
end $$;

revoke all on function public.panel_create_commission_transfer_ticket_v1(uuid,uuid,text,text,uuid,uuid,uuid,jsonb)
 from public,anon,authenticated;
grant execute on function public.panel_create_commission_transfer_ticket_v1(uuid,uuid,text,text,uuid,uuid,uuid,jsonb)
 to service_role;
