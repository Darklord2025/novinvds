-- New documents include a confirmed account email and a registered billing contact.
create or replace function public.panel_guard_invoice_buyer() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
 profile jsonb;
 buyer jsonb;
 kind text;
 verified_email text;
begin
 if tg_op = 'INSERT' then
   select data into profile from panel_profiles where user_id = new.user_id;
   kind := profile->>'kind';
   if not found or kind is null or kind not in ('personal','company')
     or nullif(btrim(profile->>'name'),'') is null then
     raise exception 'Complete your account profile before requesting an invoice';
   end if;
   select email into verified_email from auth.users where id=new.user_id and email_confirmed_at is not null;
   if nullif(btrim(verified_email),'') is null then
     raise exception 'A confirmed account email is required for invoice issuance';
   end if;
   buyer := jsonb_build_object('email',verified_email,'phone',coalesce(btrim(profile->>'phone'),''),
     'kind',kind,'name',btrim(profile->>'name'),
     'company',case when kind='company' then coalesce(btrim(profile->>'company'),'') else '' end,
     'nationalId',coalesce(btrim(profile->>'nationalId'),''),
     'economicCode',case when kind='company' then coalesce(btrim(profile->>'economicCode'),'') else '' end,
     'registrationNumber',case when kind='company' then coalesce(btrim(profile->>'registrationNumber'),'') else '' end,
     'postalCode',coalesce(btrim(profile->>'postalCode'),''),
     'address',coalesce(btrim(profile->>'address'),''));
   if kind = 'company' and not panel_buyer_official_complete(buyer) then
     raise exception 'Complete the approved company billing profile before requesting an invoice';
   end if;
   if not coalesce((buyer->>'phone') ~ '^[+]?[0-9]{7,15}$'
       and (buyer->>'postalCode') ~ '^[0-9]{10}$'
       and nullif(btrim(buyer->>'address'),'') is not null, false) then
     raise exception 'Complete the phone, address and postal code in Account Settings';
   end if;
   new.data := (new.data - 'customer' - 'payments') || jsonb_build_object('buyer',buyer);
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

-- Quotes and checkout provide the only inputs to this service-role-only RPC.
create or replace function public.panel_create_order_invoice(p_user uuid,p_invoice jsonb,p_reward_code text default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
 reward panel_referral_rewards; invoice_id uuid; subtotal bigint;
 discount bigint:=0; reward_amount bigint; discounts jsonb; entry jsonb; percent numeric;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 if p_invoice->>'currency' is distinct from 'TOMAN' or p_invoice->>'status' is distinct from 'Unpaid' then raise exception 'Invalid invoice';end if;
 select sum((i->>'price')::bigint*(i->>'quantity')::bigint) into subtotal from jsonb_array_elements(p_invoice->'items') i;
 if subtotal is null or subtotal not between 1 and 100000000000 then raise exception 'Invalid invoice amount';end if;
 discounts := coalesce(p_invoice->'discountDetails','[]'::jsonb);
 if jsonb_typeof(discounts) is distinct from 'array' or jsonb_array_length(discounts)>20 then raise exception 'Invalid discount list';end if;
 for entry in select value from jsonb_array_elements(discounts) loop
   if jsonb_typeof(entry->'amount') is distinct from 'number'
     or (entry->>'amount') !~ '^[1-9][0-9]{0,11}$'
     or length(btrim(coalesce(entry->'title'->>'fa',''))) not between 1 and 180
     or length(btrim(coalesce(entry->'title'->>'en',''))) not between 1 and 180 then raise exception 'Invalid discount';end if;
   if entry ? 'percent' then
     if jsonb_typeof(entry->'percent') is distinct from 'number' then raise exception 'Invalid discount percent';end if;
     percent := (entry->>'percent')::numeric;
     if percent<=0 or percent>100 then raise exception 'Invalid discount percent';end if;
   end if;
   discount := discount+(entry->>'amount')::bigint;
 end loop;
 if discount>subtotal then raise exception 'Discount exceeds invoice subtotal';end if;
 if p_reward_code is not null then
   select * into reward from panel_referral_rewards where user_id=p_user and code=p_reward_code for update;
   if not found or reward.redeemed_invoice is not null or reward.expires_at<=now() then raise exception 'Coupon unavailable';end if;
   if reward.reserved_invoice is not null then return reward.reserved_invoice;end if;
   reward_amount:=least(reward.cap_toman,floor((subtotal-discount)*reward.percent/100.0)::bigint);
   if reward_amount<=0 then raise exception 'Coupon has no value on this order';end if;
   discounts := discounts || jsonb_build_array(jsonb_build_object('title',jsonb_build_object('fa','تخفیف معرفی','en','Referral discount'),
     'amount',reward_amount,'percent',reward.percent));
   discount := discount+reward_amount;
 end if;
 if discount=subtotal then raise exception 'A zero-total invoice requires a separate fulfilment workflow';end if;
 invoice_id:=gen_random_uuid();
 insert into panel_invoices(id,user_id,data) values(invoice_id,p_user,p_invoice||jsonb_build_object(
   'id',invoice_id,'discount',discount,'discountDetails',discounts,'tax',round((subtotal-discount)*0.1),'rewardCode',p_reward_code));
 if p_reward_code is not null then update panel_referral_rewards set reserved_invoice=invoice_id where user_id=p_user;end if;
 return invoice_id;
end $$;

create function public.panel_guard_invoice_amounts() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
 if (new.data->'items',new.data->'currency',new.data->'tax',new.data->'discount',new.data->'discountDetails')
    is distinct from (old.data->'items',old.data->'currency',old.data->'tax',old.data->'discount',old.data->'discountDetails') then
   raise exception 'Issued invoice amounts cannot be changed';
 end if;
 return new;
end $$;
revoke all on function public.panel_guard_invoice_amounts() from public,anon,authenticated;
create trigger panel_guard_invoice_amounts before update of data on public.panel_invoices
 for each row execute function public.panel_guard_invoice_amounts();

alter table public.panel_payment_settlements add column payment_details jsonb;
-- Records verified captures only when the provider confirms the full invoice total.
create function public.panel_settle_invoice_detailed(p_user uuid,p_invoice uuid,p_reference text,p_captures jsonb)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare capture jsonb; total bigint:=0; item_amount bigint; paid_at timestamptz; method text; ref text;
 clean jsonb:='[]'; seen text[]:='{}'; previous jsonb;
begin
 if p_reference is null or length(btrim(p_reference)) not between 8 and 180
   or jsonb_typeof(p_captures) is distinct from 'array'
   or jsonb_array_length(p_captures) not between 1 and 20 then raise exception 'Invalid verified settlement'; end if;
 for capture in select value from jsonb_array_elements(p_captures) loop
   method:=capture->>'method'; ref:=nullif(btrim(capture->>'reference'),'');
   if method is null or method not in ('online','card','card2card','transfer','crypto','perfectmoney','wallet')
     or jsonb_typeof(capture->'amountToman') is distinct from 'number'
     or (capture->>'amountToman') !~ '^[1-9][0-9]{0,11}$' then raise exception 'Invalid verified payment';end if;
   paid_at:=(capture->>'paidAt')::timestamptz;
   if paid_at is null or not isfinite(paid_at) or paid_at>now()+interval '5 minutes'
     or (ref is not null and (length(ref)>180 or ref=any(seen))) then raise exception 'Invalid payment date or reference';end if;
   if ref is not null then seen:=array_append(seen,ref);end if;
   item_amount:=(capture->>'amountToman')::bigint; total:=total+item_amount;
   clean:=clean||jsonb_build_array(jsonb_build_object('method',method,'amountToman',item_amount,'paidAt',paid_at,'reference',ref));
 end loop;
 perform panel_settle_invoice(p_user,p_invoice,total,btrim(p_reference));
 select payment_details into previous from panel_payment_settlements
   where payment_reference=btrim(p_reference) and user_id=p_user and invoice_id=p_invoice for update;
 if previous is not null and previous<>clean then raise exception 'Verified captures cannot be changed';end if;
 if previous is null then
   update panel_payment_settlements set payment_details=clean
    where payment_reference=btrim(p_reference) and user_id=p_user and invoice_id=p_invoice;
 end if;
end $$;
revoke all on function public.panel_settle_invoice_detailed(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.panel_settle_invoice_detailed(uuid,uuid,text,jsonb) to service_role;
