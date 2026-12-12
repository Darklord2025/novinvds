-- Buyer data is taken from the owning account at issuance. Existing rows are
-- left untouched, including legacy invoices with no buyer snapshot.
create function public.panel_buyer_official_complete(p_buyer jsonb) returns boolean
language sql immutable set search_path = public, pg_temp as $$
 select coalesce(
   nullif(btrim(p_buyer->>'name'),'') is not null and
   nullif(btrim(p_buyer->>'address'),'') is not null and
   (p_buyer->>'postalCode') ~ '^[0-9]{10}$' and
   case p_buyer->>'kind'
   when 'personal' then (p_buyer->>'nationalId') ~ '^[0-9]{10}$'
   when 'company' then (p_buyer->>'nationalId') ~ '^[0-9]{11}$' and
     nullif(btrim(p_buyer->>'company'),'') is not null and
     nullif(btrim(p_buyer->>'economicCode'),'') is not null and
     nullif(btrim(p_buyer->>'registrationNumber'),'') is not null
   else false end,
 false);
$$;
revoke all on function public.panel_buyer_official_complete(jsonb) from public,anon,authenticated;

create function public.panel_guard_invoice_buyer() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
 profile jsonb;
 buyer jsonb;
 kind text;
begin
 if tg_op = 'INSERT' then
   select data into profile from panel_profiles where user_id = new.user_id;
   kind := profile->>'kind';
   if not found or kind is null or kind not in ('personal','company')
     or nullif(btrim(profile->>'name'),'') is null then
     raise exception 'Complete your account profile before requesting an invoice';
   end if;
   buyer := jsonb_build_object('kind',kind,'name',btrim(profile->>'name'),
     'company',case when kind='company' then coalesce(btrim(profile->>'company'),'') else '' end,
     'nationalId',coalesce(btrim(profile->>'nationalId'),''),
     'economicCode',case when kind='company' then coalesce(btrim(profile->>'economicCode'),'') else '' end,
     'registrationNumber',case when kind='company' then coalesce(btrim(profile->>'registrationNumber'),'') else '' end,
     'postalCode',coalesce(btrim(profile->>'postalCode'),''),
     'address',coalesce(btrim(profile->>'address'),''));
   if kind = 'company' and not panel_buyer_official_complete(buyer) then
     raise exception 'Complete the approved company billing profile before requesting an invoice';
   end if;
   new.data := (new.data - 'customer') || jsonb_build_object('buyer',buyer);
 elsif new.user_id is distinct from old.user_id
   or new.data->'buyer' is distinct from old.data->'buyer'
   or new.data->'customer' is distinct from old.data->'customer' then
   raise exception 'Issued invoice buyer cannot be changed';
 end if;
 if nullif(btrim(new.data->>'officialNumber'),'') is not null then
   if tg_op = 'INSERT' then
     if new.data->>'status' is distinct from 'Paid' or not panel_buyer_official_complete(new.data->'buyer') then
       raise exception 'Official issuance requires payment and a complete buyer snapshot';
     end if;
   elsif new.data->'officialNumber' is distinct from old.data->'officialNumber' and
     (new.data->>'status' is distinct from 'Paid' or not panel_buyer_official_complete(new.data->'buyer')) then
     raise exception 'Official issuance requires payment and a complete buyer snapshot';
   end if;
 end if;
 return new;
end;
$$;
revoke all on function public.panel_guard_invoice_buyer() from public,anon,authenticated;
create trigger panel_guard_invoice_buyer before insert or update of user_id,data on public.panel_invoices
 for each row execute function public.panel_guard_invoice_buyer();

-- Keep the deployed signature for compatibility; never use caller-supplied identity.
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
 insert into panel_tickets(user_id,subject,department,messages)
   values(p_user,'درخواست فاکتور رسمی / Official invoice: '||p_invoice,'billing',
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
