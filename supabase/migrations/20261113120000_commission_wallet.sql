-- Preserve historical credit. New verified affiliate settlements use the commission wallet.
alter table public.panel_ledger
 add column wallet_kind text not null default 'credit' check (wallet_kind in ('credit','commission'));
create index panel_ledger_wallet_balance on public.panel_ledger(user_id,wallet_kind) where status='confirmed';

create table public.panel_commission_transfers (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 request_key uuid not null,
 tracking_number text not null unique,
 gross_toman bigint not null check (gross_toman > 0),
 fee_toman bigint not null check (fee_toman = 0),
 net_toman bigint not null check (net_toman = gross_toman - fee_toman),
 requested_at timestamptz not null,
 completed_at timestamptz not null check (completed_at >= requested_at),
 unique(user_id,id),
 unique(user_id,request_key)
);
create index panel_commission_transfer_history on public.panel_commission_transfers(user_id,completed_at desc,id desc);
alter table public.panel_commission_transfers enable row level security;
revoke all on public.panel_commission_transfers from public,anon,authenticated;
grant select on public.panel_commission_transfers to service_role;

create function public.panel_wallet_reserved_v1(p_user uuid,p_wallet text) returns bigint
language sql stable set search_path=public,pg_temp as $$
 select coalesce(sum((data->>'amountToman')::bigint),0)::bigint from panel_requests
 where user_id=p_user and kind='withdraw' and status in ('pending','approved')
   and coalesce(data->>'walletKind','credit')=p_wallet;
$$;

create function public.panel_wallet_available_v1(p_user uuid,p_wallet text) returns bigint
language sql stable set search_path=public,pg_temp as $$
 select coalesce(sum(amount_toman),0)::bigint - panel_wallet_reserved_v1(p_user,p_wallet)
 from panel_ledger where user_id=p_user and wallet_kind=p_wallet and status='confirmed';
$$;

create or replace function public.panel_request_withdrawal(p_user uuid,p_amount bigint,p_data jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare wallet text:=coalesce(p_data->>'walletKind','credit'); request_id uuid;
begin
 if wallet not in ('credit','commission') then raise exception 'Invalid wallet'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 if p_amount is null or p_amount<=0 or p_amount>panel_wallet_available_v1(p_user,wallet)
   then raise exception 'Insufficient available funds'; end if;
 insert into panel_requests(user_id,kind,data) values(p_user,'withdraw',
   coalesce(p_data,'{}'::jsonb)||jsonb_build_object('amountToman',p_amount,'walletKind',wallet))
   returning id into request_id;
 return request_id;
end $$;

create function public.panel_transfer_commission_v1(p_user uuid,p_amount bigint,p_key uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
 transfer_id uuid:=gen_random_uuid();
 prior panel_commission_transfers;
 tracking text:='CT-'||upper(replace(transfer_id::text,'-',''));
 started timestamptz:=clock_timestamp();
begin
 if p_key is null or p_amount is null or p_amount not between 1 and 100000000000
   then raise exception 'Invalid transfer amount or request key'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 select * into prior from panel_commission_transfers where user_id=p_user and request_key=p_key;
 if found then
   if prior.gross_toman<>p_amount then raise exception 'Request key already used with a different amount'; end if;
   return prior.id;
 end if;
 if p_amount>panel_wallet_available_v1(p_user,'commission')
   then raise exception 'Insufficient available commission' using errcode='PT409'; end if;
 insert into panel_ledger(user_id,wallet_kind,category,description,amount_toman,status,provider_reference)
 values
  (p_user,'commission','commission-transfer',tracking,-p_amount,'confirmed','commission-transfer:debit:'||transfer_id),
  (p_user,'credit','commission-transfer',tracking,p_amount,'confirmed','commission-transfer:credit:'||transfer_id);
 insert into panel_commission_transfers(id,user_id,request_key,tracking_number,gross_toman,fee_toman,net_toman,requested_at,completed_at)
 values(transfer_id,p_user,p_key,tracking,p_amount,0,p_amount,started,clock_timestamp());
 insert into panel_notifications(user_id,title,body) values(p_user,
   jsonb_build_object('fa','انتقال پورسانت انجام شد','en','Commission transfer completed'),
   jsonb_build_object('fa','پورسانت به اعتبار حساب اضافه شد. شماره پیگیری: '||tracking,
                      'en','Commission was added to your credit wallet. Tracking number: '||tracking));
 return transfer_id;
end $$;

create function public.panel_commission_balances_v1(p_user uuid) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object(
  'availableToman',greatest(0,panel_wallet_available_v1(p_user,'commission')),
  'creditAvailableToman',panel_wallet_available_v1(p_user,'credit'),
  'reservedToman',panel_wallet_reserved_v1(p_user,'commission'),
  'confirmedToman',coalesce(sum(amount_toman) filter (
     where category='affiliate' and status='confirmed' and amount_toman>0),0),
  'pendingToman',coalesce(sum(amount_toman) filter (
     where category='affiliate' and status='pending' and amount_toman>0),0),
  'transferredToman',coalesce(-sum(amount_toman) filter (where category='commission-transfer' and status='confirmed'),0),
  'reversedToman',coalesce(-sum(amount_toman) filter (where category='affiliate' and status='confirmed' and amount_toman<0),0)
 ) from panel_ledger where user_id=p_user and wallet_kind='commission';
$$;

revoke all on function public.panel_wallet_reserved_v1(uuid,text),public.panel_wallet_available_v1(uuid,text),
 public.panel_transfer_commission_v1(uuid,bigint,uuid),public.panel_commission_balances_v1(uuid) from public,anon,authenticated;
grant execute on function public.panel_transfer_commission_v1(uuid,bigint,uuid),
 public.panel_commission_balances_v1(uuid) to service_role;

create or replace function public.panel_credit_affiliate() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare sponsor uuid; program jsonb; rate numeric; invoice jsonb; subtotal bigint; credit bigint; entry uuid;
begin
 select sponsor_id into sponsor from panel_referrals where referred_id=new.user_id;
 if sponsor is null or sponsor=new.user_id then return new;end if;
 select data into program from panel_affiliates where user_id=sponsor for update;
 if program->>'approved' is distinct from 'true' or coalesce(program->>'ratePercent','') !~ '^([0-9]+)(\.[0-9]+)?$' then return new;end if;
 rate:=(program->>'ratePercent')::numeric;
 if rate<=0 or rate>100 then return new;end if;
 select data into invoice from panel_invoices where id=new.invoice_id and user_id=new.user_id;
 -- Funding a wallet is not a service purchase.
 if invoice is null or invoice->>'kind' in ('deposit','wallet-topup') then return new;end if;
 select sum((i->>'price')::bigint*(i->>'quantity')::bigint) into subtotal from jsonb_array_elements(invoice->'items') i;
 credit:=floor(greatest(0,subtotal-coalesce((invoice->>'discount')::bigint,0))*rate/100.0);
 if credit<=0 then return new;end if;
 insert into panel_ledger(user_id,wallet_kind,category,description,amount_toman,status,provider_reference)
 values(sponsor,'commission','affiliate','Affiliate commission / پورسانت معرفی: '||new.invoice_id,credit,'confirmed','affiliate:'||new.invoice_id)
 on conflict(provider_reference) do nothing returning id into entry;
 if entry is not null then
  update panel_affiliates set data=data||jsonb_build_object('commissions',coalesce(data->'commissions','[]'::jsonb)||jsonb_build_array(jsonb_build_object('id',new.invoice_id,'at',new.settled_at,'amountToman',credit,'status','paid'))) where user_id=sponsor;
 end if;
 return new;
end $$;
