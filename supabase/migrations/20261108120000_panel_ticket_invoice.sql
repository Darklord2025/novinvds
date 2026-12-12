-- Bind the link to the ticket owner even when the message includes files.
alter table public.panel_invoices add constraint panel_invoice_owner_identity unique(user_id,id);
alter table public.panel_tickets add column invoice_id uuid,
 add constraint panel_ticket_invoice_billing check(invoice_id is null or department='billing'),
 add constraint panel_ticket_invoice_fk foreign key(user_id,invoice_id)
   references public.panel_invoices(user_id,id) on delete set null (invoice_id);

create function public.panel_ticket_write_with_files(p_user uuid,p_batch uuid,p_ticket uuid,
 p_subject text,p_department text,p_context jsonb,p_reference uuid,p_body text,p_files jsonb,p_invoice uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare row_id uuid;
begin
 if p_invoice is not null and (p_ticket is not null or p_department is distinct from 'billing') then
   raise exception 'Only new billing tickets can link invoices';
 end if;
 row_id:=panel_ticket_write_with_files(p_user,p_batch,p_ticket,p_subject,p_department,p_context,p_reference,p_body,p_files);
 if p_invoice is not null then
   update panel_tickets set invoice_id=p_invoice where id=row_id and user_id=p_user;
 end if;
 return row_id;
end $$;
revoke all on function public.panel_ticket_write_with_files(uuid,uuid,uuid,text,text,jsonb,uuid,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.panel_ticket_write_with_files(uuid,uuid,uuid,text,text,jsonb,uuid,text,jsonb,uuid) to service_role;

create or replace function public.panel_official_request(p_user uuid,p_invoice uuid,p_profile jsonb)
returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare
 invoice jsonb;
 ticket_number bigint;
begin
 select data into invoice from panel_invoices where user_id=p_user and id=p_invoice for update;
 if not found then raise exception 'Invoice unavailable'; end if;
 if not panel_buyer_official_complete(invoice->'buyer') then
   raise exception 'The issued buyer snapshot is incomplete; contact billing';
 end if;
 select (data->>'ticketNumber')::bigint into ticket_number from panel_requests
   where user_id=p_user and kind='official-invoice' and data->>'invoiceId'=p_invoice::text
     and status='pending' and data->>'ticketNumber' is not null
   order by created_at desc limit 1;
 if ticket_number is not null then return ticket_number; end if;
 insert into panel_tickets(user_id,subject,department,invoice_id,messages)
   values(p_user,'درخواست فاکتور رسمی / Official invoice: '||p_invoice,'billing',p_invoice,
     jsonb_build_array(jsonb_build_object('body',
       'درخواست ثبت شد. هویت خریدار از سند صادرشده خوانده می‌شود. / Request registered. Buyer identity comes from the issued document.',
       'at',now(),'sender','customer')))
   returning number into ticket_number;
 insert into panel_requests(user_id,kind,data) values(p_user,'official-invoice',
   jsonb_build_object('invoiceId',p_invoice,'profile',invoice->'buyer','ticketNumber',ticket_number));
 return ticket_number;
end;
$$;
revoke all on function public.panel_official_request(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.panel_official_request(uuid,uuid,jsonb) to service_role;
