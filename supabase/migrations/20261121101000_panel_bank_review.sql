-- Keep the existing requests and wallet reservation ledger. Legacy bank records
-- are kept but require new, verifiable ownership evidence before use.
create table public.panel_bank_owner_proofs (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('personal','company')),
  legal_id text not null,
  representative_id text,
  iban text not null check (iban ~ '^IR[0-9]{24}$'),
  account_holder_legal_id text not null check (account_holder_legal_id = legal_id),
  evidence_reference text not null check (length(trim(evidence_reference)) >= 8),
  reviewer_id uuid not null,
  verified_at timestamptz not null default clock_timestamp(),
  revoked_at timestamptz,
  primary key (user_id, iban),
  check ((kind='personal' and legal_id ~ '^[0-9]{10}$' and representative_id is null)
      or (kind='company' and legal_id ~ '^[0-9]{11}$'
        and representative_id is not null and representative_id ~ '^[0-9]{10}$'))
);

create table public.panel_bank_methods (
  method text primary key check (method in ('transfer','card2card')),
  enabled boolean not null default false,
  destination_label text not null,
  destination_reference text not null
);

create table public.panel_bank_review_log (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.panel_requests(id) on delete cascade,
  reviewer_id uuid not null,
  decision text not null check (decision in ('approved','rejected')),
  evidence_reference text not null check (length(trim(evidence_reference)) >= 8),
  at timestamptz not null default clock_timestamp(),
  unique (request_id)
);

alter table public.panel_bank_owner_proofs enable row level security;
alter table public.panel_bank_methods enable row level security;
alter table public.panel_bank_review_log enable row level security;
revoke all on public.panel_bank_owner_proofs, public.panel_bank_methods, public.panel_bank_review_log from public, anon, authenticated;
grant select on public.panel_bank_methods to service_role;

create unique index panel_bank_add_funds_reference_v1 on public.panel_requests((data->>'destination'),(data->>'reference'))
  where kind = 'bank-deposit' and status <> 'rejected';
create unique index panel_bank_request_key_v1 on public.panel_requests(user_id, kind, (data->>'requestKey'))
  where kind in ('bank-deposit','withdraw') and data ? 'requestKey';

create function public.panel_bank_owner_v1(p_user uuid, p_iban text default null)
returns text language sql stable security definer set search_path = '' as $$
  select o.iban
  from public.panel_bank_owner_proofs o join public.panel_profiles p using (user_id)
  where o.user_id=p_user and o.revoked_at is null
    and coalesce(p.data->>'kind','personal')=o.kind and p.data->>'nationalId'=o.legal_id
    and (o.kind='personal' or p.data->>'representativeNationalId'=o.representative_id)
    and (p_iban is null or p_iban=o.iban)
  order by o.verified_at desc, o.iban asc limit 1
$$;

create function public.panel_bank_request_v1(
  p_user uuid, p_kind text, p_amount bigint, p_key uuid, p_method text default null,
  p_reference text default null, p_ticket_number bigint default null, p_wallet text default 'credit',
  p_iban text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  own_iban text;
  destination text;
  receipt_ticket uuid;
  prior public.panel_requests;
  payload jsonb;
  result uuid;
begin
  if p_key is null or p_amount is null or p_amount not between 1 and 100000000000
     or p_kind is null or p_kind not in ('withdraw','bank-deposit') then
    raise exception 'Invalid bank request';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  select * into prior from public.panel_requests
    where user_id=p_user and kind=p_kind and data->>'requestKey'=p_key::text;
  if found then
    if (prior.data->>'amountToman')::bigint <> p_amount
       or (p_kind='withdraw' and prior.data->>'walletKind' is distinct from p_wallet)
       or (p_kind='withdraw' and p_iban is not null and prior.data->>'iban' <> p_iban)
       or (p_kind='bank-deposit' and (prior.data->>'method' is distinct from p_method
           or prior.data->>'reference' is distinct from p_reference
           or (prior.data->>'receiptTicketNumber')::bigint is distinct from p_ticket_number)) then
      raise exception 'Bank request key already used';
    end if;
    return prior.id;
  end if;

  own_iban := public.panel_bank_owner_v1(p_user,p_iban);
  if own_iban is null or (p_iban is not null and p_iban <> own_iban) then
    raise exception 'Verified bank owner required';
  end if;

  payload := jsonb_build_object('requestKey',p_key,'amountToman',p_amount,'iban',own_iban);
  if p_kind='withdraw' then
    return public.panel_request_withdrawal(p_user,p_amount,
      payload||jsonb_build_object('walletKind',p_wallet,'requiresOwnershipReview',true));
  end if;

  select destination_reference into destination from public.panel_bank_methods
    where method=p_method and enabled for share;
  if not found or p_reference is null or p_reference !~ '^[A-Z0-9-]{4,64}$' then
    raise exception 'Bank method or payment reference unavailable';
  end if;

  select t.id into receipt_ticket from public.panel_tickets t
    where t.number=p_ticket_number and t.user_id=p_user and t.department='billing'
      and exists(select 1 from public.panel_ticket_upload_batches b
        where b.ticket_id=t.id and b.user_id=p_user and b.state='committed');
  if not found then raise exception 'A billing ticket with a receipt is required'; end if;

  insert into public.panel_requests(user_id,kind,data) values (p_user,p_kind,
    payload||jsonb_build_object('method',p_method,'reference',p_reference,'destination',destination,
      'receiptTicketId',receipt_ticket,'receiptTicketNumber',p_ticket_number)) returning id into result;
  return result;
end;
$$;

create function public.panel_review_bank_v1(
  p_reviewer uuid, p_request uuid, p_decision text, p_evidence text,
  p_kind text default null, p_legal_id text default null, p_representative_id text default null,
  p_bank_owner_id text default null, p_iban text default null,
  p_amount bigint default null, p_destination text default null, p_reference text default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  request public.panel_requests;
  profile jsonb;
begin
  if p_reviewer is null or p_decision is null or p_decision not in ('approved','rejected')
     or coalesce(length(trim(p_evidence)),0) not between 8 and 200 then
    raise exception 'A finance reviewer and verified evidence are required';
  end if;
  select * into request from public.panel_requests where id=p_request
    and (kind in ('bank-verification','bank-deposit') or (kind='withdraw' and data ? 'requestKey')) for update;
  if not found or request.user_id=p_reviewer then raise exception 'Bank request unavailable'; end if;
  if request.status <> 'pending' then
    if exists(select 1 from public.panel_bank_review_log log where log.request_id=p_request
                and log.reviewer_id=p_reviewer and log.decision=p_decision and log.evidence_reference=p_evidence)
      then return;
    end if;
    raise exception 'Bank request already reviewed';
  end if;

  if p_decision='approved' and request.kind='bank-verification' then
    select data into profile from public.panel_profiles where user_id=request.user_id for update;
    if profile is null or p_kind is null or p_legal_id is null or p_bank_owner_id is distinct from p_legal_id
       or p_iban is distinct from request.data->>'iban' or p_iban is null
       or p_kind is distinct from coalesce(profile->>'kind','personal')
       or p_legal_id is distinct from profile->>'nationalId'
       or (p_kind='company' and p_representative_id is distinct from profile->>'representativeNationalId')
       then raise exception 'Ownership does not match the verified account'; end if;
    insert into public.panel_bank_owner_proofs(user_id,kind,legal_id,representative_id,iban,
      account_holder_legal_id,evidence_reference,reviewer_id)
      values(request.user_id,p_kind,p_legal_id,p_representative_id,p_iban,p_bank_owner_id,p_evidence,p_reviewer)
    on conflict (user_id,iban) do update set kind=excluded.kind,legal_id=excluded.legal_id,
      representative_id=excluded.representative_id,iban=excluded.iban,
      account_holder_legal_id=excluded.account_holder_legal_id,evidence_reference=excluded.evidence_reference,
      reviewer_id=excluded.reviewer_id,verified_at=excluded.verified_at,revoked_at=null;
    insert into public.panel_bank_accounts(user_id,iban,owner_name,verified_at)
      values(request.user_id,p_iban,case when p_kind='company' then profile->>'company' else profile->>'name' end,clock_timestamp())
    on conflict (user_id) do update set iban=excluded.iban,owner_name=excluded.owner_name,verified_at=excluded.verified_at;
  elsif p_decision='approved' then
    if p_iban is null or p_iban is distinct from request.data->>'iban'
       or p_iban is distinct from public.panel_bank_owner_v1(request.user_id,p_iban)
       or p_amount is distinct from (request.data->>'amountToman')::bigint
       or (request.kind='bank-deposit' and
           (p_destination is distinct from request.data->>'destination' or p_reference is distinct from request.data->>'reference'))
       then raise exception 'Transfer evidence does not match the request'; end if;
  end if;
  insert into public.panel_bank_review_log(request_id,reviewer_id,decision,evidence_reference)
    values(p_request,p_reviewer,p_decision,p_evidence);
  update public.panel_requests set status=p_decision where id=p_request;
end;
$$;

revoke all on function public.panel_bank_owner_v1(uuid,text),
  public.panel_bank_request_v1(uuid,text,bigint,uuid,text,text,bigint,text,text),
  public.panel_review_bank_v1(uuid,uuid,text,text,text,text,text,text,text,bigint,text,text)
  from public, anon, authenticated;
grant execute on function public.panel_bank_owner_v1(uuid,text),
  public.panel_bank_request_v1(uuid,text,bigint,uuid,text,text,bigint,text,text),
  public.panel_review_bank_v1(uuid,uuid,text,text,text,text,text,text,text,bigint,text,text)
  to service_role;

-- A verified reconciliation event posts exactly one ledger entry and clears a
-- withdrawal reservation in the same transaction.
create table public.panel_bank_reconciliations (
  request_id uuid primary key references public.panel_requests(id),
  source text not null,
  external_id text not null,
  reviewer_id uuid,
  ledger_id uuid not null unique references public.panel_ledger(id),
  at timestamptz not null default clock_timestamp(),
  unique (external_id)
);
alter table public.panel_bank_reconciliations enable row level security;
revoke all on public.panel_bank_reconciliations from public, anon, authenticated;

create function public.panel_reconcile_bank_v1(
  p_request uuid, p_source text, p_external_id text, p_iban text, p_amount bigint,
  p_destination text default null, p_reference text default null, p_reviewer uuid default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid;
  request public.panel_requests;
  prior public.panel_bank_reconciliations;
  ledger_id uuid;
  wallet text;
begin
  if p_source is null or p_source !~ '^(manual|provider:[a-z0-9-]{1,40})$'
     or p_external_id is null or p_external_id !~ '^[A-Za-z0-9:_.-]{4,120}$'
     or ((p_source='manual') <> (p_reviewer is not null)) then
    raise exception 'Verified bank reconciliation source required';
  end if;
  select user_id into owner_id from public.panel_requests where id=p_request;
  if not found or owner_id=p_reviewer then raise exception 'Bank request unavailable'; end if;

  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
  select * into request from public.panel_requests where id=p_request and
    (kind='bank-deposit' or (kind='withdraw' and data ? 'requestKey')) for update;
  if not found then raise exception 'Bank request unavailable'; end if;
  if p_iban is null or p_iban is distinct from request.data->>'iban' or
     p_amount is distinct from (request.data->>'amountToman')::bigint or
     (request.kind='bank-deposit' and
       (p_destination is distinct from request.data->>'destination' or p_reference is distinct from request.data->>'reference'))
    then raise exception 'Bank reconciliation does not match the request'; end if;

  select * into prior from public.panel_bank_reconciliations where request_id=p_request;
  if found then
    if prior.source=p_source and prior.external_id=p_external_id then return prior.ledger_id; end if;
    raise exception 'Bank request already reconciled';
  end if;

  if (request.status <> 'approved' and
       (request.kind='withdraw' or p_source='manual' or request.status <> 'pending'))
     or p_iban is distinct from public.panel_bank_owner_v1(owner_id,p_iban) then
    raise exception 'Request is not eligible for settlement';
  end if;

  wallet := case when request.kind='withdraw' then request.data->>'walletKind' else 'credit' end;
  insert into public.panel_ledger(user_id,category,description,amount_toman,status,wallet_kind,provider_reference)
    values(owner_id,case when request.kind='withdraw' then 'withdrawal' else 'deposit' end,
           case when request.kind='withdraw' then 'Bank withdrawal' else 'Bank deposit' end,
           case when request.kind='withdraw' then -p_amount else p_amount end,'confirmed',wallet,
           'bank-v1:'||p_request::text) returning id into ledger_id;
  insert into public.panel_bank_reconciliations(request_id,source,external_id,reviewer_id,ledger_id)
    values(p_request,p_source,p_external_id,p_reviewer,ledger_id);
  update public.panel_requests set status='settled' where id=p_request;
  return ledger_id;
end;
$$;
revoke all on function public.panel_reconcile_bank_v1(uuid,text,text,text,bigint,text,text,uuid)
  from public, anon, authenticated;
grant execute on function public.panel_reconcile_bank_v1(uuid,text,text,text,bigint,text,text,uuid)
  to service_role;
