-- Manual funding uses the existing bank review queue, reconciliation, and ledger.
create table public.panel_funding_destinations (
  id uuid primary key default gen_random_uuid(),
  method text not null check (method in ('card2card','account','transfer')),
  active boolean not null default false,
  bank_name text not null check (length(trim(bank_name)) between 1 and 100),
  beneficiary text not null check (length(trim(beneficiary)) between 1 and 140),
  card_number text check (card_number ~ '^[0-9]{16}$'),
  account_number text check (account_number ~ '^[0-9-]{4,40}$'),
  iban text check (iban ~ '^IR[0-9]{24}$'),
  reference text not null unique check (reference ~ '^[A-Za-z0-9:_.-]{4,120}$'),
  instructions jsonb not null default '{}',
  min_toman bigint not null check (min_toman between 1 and 100000000000),
  max_toman bigint not null check (max_toman between min_toman and 100000000000),
  check (case when method='card2card' then card_number is not null
         else account_number is not null or iban is not null end)
);
alter table public.panel_funding_destinations enable row level security;
revoke all on public.panel_funding_destinations from public,anon,authenticated;
grant select,insert,update on public.panel_funding_destinations to service_role;

create function public.panel_manual_funding_open_v1(
  p_user uuid,p_key uuid,p_destination uuid,p_amount bigint,p_iban text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  target public.panel_funding_destinations;
  request public.panel_requests;
  owner_iban text;
  expires_at timestamptz;
begin
  if p_key is null or p_amount is null or p_destination is null then raise exception 'Invalid funding request'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  select * into request from public.panel_requests where user_id=p_user and kind='bank-deposit'
    and data->>'requestKey'=p_key::text;
  if found then
    if request.data->>'destinationId' is distinct from p_destination::text
       or (request.data->>'amountToman')::bigint is distinct from p_amount
       or (p_iban is not null and p_iban is distinct from request.data->>'iban')
      then raise exception 'Funding key reused with different details'; end if;
  else
    owner_iban := public.panel_bank_owner_v1(p_user,p_iban);
    if owner_iban is null then raise exception 'Verified bank owner required'; end if;
    select * into target from public.panel_funding_destinations where id=p_destination and active for share;
    if not found or p_amount not between target.min_toman and target.max_toman
      then raise exception 'Funding destination or amount unavailable'; end if;
    expires_at := clock_timestamp()+interval '24 hours';
    insert into public.panel_requests(user_id,kind,status,data)
      values(p_user,'bank-deposit','awaiting_payment',
        jsonb_build_object('requestKey',p_key,'amountToman',p_amount,'iban',owner_iban,
          'destinationId',target.id,'destination',target.reference,'method',target.method,'expiresAt',expires_at,
          'paymentCode','NV-'||upper(replace(gen_random_uuid()::text,'-','')),
          'destinationSnapshot',jsonb_build_object('name',target.bank_name,'beneficiary',target.beneficiary,
            'card',target.card_number,'account',target.account_number,'iban',target.iban,'instructions',target.instructions)))
      returning * into request;
  end if;
  return jsonb_build_object('id',request.id,
    'status',case when request.status='awaiting_payment' and (request.data->>'expiresAt')::timestamptz<=clock_timestamp()
      then 'expired' else request.status end,
    'amountToman',request.data->'amountToman','paymentCode',request.data->'paymentCode','expiresAt',request.data->'expiresAt',
    'destination',request.data->'destinationSnapshot');
end;
$$;

create function public.panel_manual_funding_receipt_v1(
  p_user uuid,p_request uuid,p_reference text,p_payment_at timestamptz,p_amount bigint,p_last_four text,
  p_note text default null,p_batch uuid default null,p_files jsonb default '[]'
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  request public.panel_requests;
  evidence jsonb;
  receipt_ticket uuid;
begin
  if p_reference is null or p_reference !~ '^[A-Z0-9-]{4,64}$' or p_payment_at is null
    or p_last_four is null or p_last_four !~ '^[0-9]{4}$' or length(coalesce(p_note,''))>1000 then
    raise exception 'Invalid receipt information';
  end if;
  select * into request from public.panel_requests
    where id=p_request and user_id=p_user and kind='bank-deposit' and data ? 'destinationId' for update;
  if not found then raise exception 'Funding request unavailable'; end if;
  evidence := jsonb_build_object('reference',p_reference,'paymentAt',p_payment_at,'reportedAmountToman',p_amount,
    'lastFour',p_last_four,'notes',nullif(trim(coalesce(p_note,'')),''));
  if request.status in ('pending','approved','settled') and request.data->'receipt'=evidence then
    return request.id;
  end if;
  if request.status<>'awaiting_payment' or (request.data->>'expiresAt')::timestamptz<=clock_timestamp() then
    raise exception 'Funding request closed or expired';
  end if;
  if p_amount is distinct from (request.data->>'amountToman')::bigint
    or p_payment_at<request.created_at-interval '5 minutes' or p_payment_at>clock_timestamp()+interval '5 minutes'
    or public.panel_bank_owner_v1(p_user,request.data->>'iban') is null then
    raise exception 'Receipt amount, payment date, or owner does not match';
  end if;
  if p_batch is not null then
    receipt_ticket := public.panel_ticket_write_with_files(p_user,p_batch,null,'مدرک واریز / Deposit evidence',
      'billing','{}'::jsonb,null,'مدرک پیوست درخواست واریز / Attachment for deposit request '||request.id::text,
      p_files,null);
  end if;
  update public.panel_requests set status='pending',data=data||jsonb_build_object('receipt',evidence,'reference',p_reference,
    'receiptTicketId',receipt_ticket,'receiptTicketNumber',(select number from public.panel_tickets where id=receipt_ticket),
    'receiptSubmittedAt',clock_timestamp()) where id=p_request;
  return request.id;
end;
$$;

create function public.panel_manual_funding_cancel_v1(p_user uuid,p_request uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  update public.panel_requests set status='cancelled'
    where user_id=p_user and id=p_request and kind='bank-deposit' and status='awaiting_payment' and data ? 'destinationId';
  return found;
end;
$$;

create function public.panel_manual_funding_notice_v1() returns trigger language plpgsql security definer set search_path='' as $$
declare
  heading jsonb;
begin
  if old.status=new.status or new.kind<>'bank-deposit' or not (new.data ? 'destinationId') then return new; end if;
  heading := case new.status
    when 'pending' then '{"fa":"رسید واریز ثبت شد","en":"Deposit receipt registered"}'::jsonb
    when 'approved' then '{"fa":"مدرک واریز تأیید شد و در انتظار تسویه است","en":"Deposit reviewed and awaiting settlement"}'::jsonb
    when 'rejected' then '{"fa":"درخواست واریز رد شد","en":"Deposit request rejected"}'::jsonb
    when 'settled' then '{"fa":"موجودی کیف پول افزایش یافت","en":"Wallet credited"}'::jsonb
    else null end;
  if heading is not null then
    insert into public.panel_notifications(user_id,title,body) values(new.user_id,heading,
      jsonb_build_object('fa','شناسه درخواست · '||new.id::text,'en','Request ID · '||new.id::text));
  end if;
  return new;
end;
$$;
create trigger panel_manual_funding_notice after update of status on public.panel_requests
for each row execute function public.panel_manual_funding_notice_v1();

revoke all on function public.panel_manual_funding_open_v1(uuid,uuid,uuid,bigint,text),
  public.panel_manual_funding_receipt_v1(uuid,uuid,text,timestamptz,bigint,text,text,uuid,jsonb),
  public.panel_manual_funding_cancel_v1(uuid,uuid),public.panel_manual_funding_notice_v1() from public,anon,authenticated;
grant execute on function public.panel_manual_funding_open_v1(uuid,uuid,uuid,bigint,text),
  public.panel_manual_funding_receipt_v1(uuid,uuid,text,timestamptz,bigint,text,text,uuid,jsonb),
  public.panel_manual_funding_cancel_v1(uuid,uuid) to service_role;
