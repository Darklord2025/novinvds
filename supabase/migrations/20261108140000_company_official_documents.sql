create table public.panel_financial_seller(
 active boolean primary key default true check(active),
 data jsonb not null check(jsonb_typeof(data)='object')
);
create table public.panel_official_documents(
 id uuid primary key default gen_random_uuid(),
 invoice_id uuid not null unique,
 user_id uuid not null references auth.users(id) on delete cascade,
 document jsonb not null,
 state text not null default 'draft' check(state in ('draft','issued')),
 official_number text unique, verification_reference text unique,
 created_at timestamptz not null default now(), issued_at timestamptz,
 foreign key(user_id,invoice_id) references public.panel_invoices(user_id,id) on delete cascade,
 check((state='issued')=(official_number is not null and verification_reference is not null and issued_at is not null))
);
alter table public.panel_financial_seller enable row level security;
alter table public.panel_official_documents enable row level security;
revoke all on public.panel_financial_seller,public.panel_official_documents from public,anon,authenticated,service_role;
grant select,insert,update on public.panel_financial_seller to service_role;
grant select on public.panel_official_documents to service_role;

create function public.panel_company_billing_approved(p_user uuid,p_buyer jsonb)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(p_buyer->>'kind'='company' and panel_buyer_official_complete(p_buyer)
   and nullif(btrim(p_buyer->>'email'),'') is not null
   and (p_buyer->>'phone') ~ '^[+]?[0-9]{7,15}$'
   and exists(select 1 from panel_profiles p join panel_requests r on r.user_id=p.user_id
     where p.user_id=p_user and p.data->>'kind'='company'
       and panel_buyer_official_complete(p.data)
       and p.data->>'nationalId'=p_buyer->>'nationalId'
       and r.kind='account-conversion' and r.status='approved'
       and r.data->>'nationalId'=p_buyer->>'nationalId'
       and nullif(r.data->>'reviewEvidenceReference','') is not null),false);
$$;
revoke all on function public.panel_company_billing_approved(uuid,jsonb) from public,anon,authenticated;

create function public.panel_prepare_official_document(p_user uuid,p_invoice uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare i panel_invoices; d panel_official_documents; seller jsonb; doc jsonb; ready boolean;
begin
 select * into i from panel_invoices where id=p_invoice and user_id=p_user for update;
 if not found then raise exception 'Invoice unavailable';end if;
 select * into d from panel_official_documents where invoice_id=p_invoice and user_id=p_user;
 if found and d.state='issued' then return jsonb_build_object('id',d.id,'state',d.state,'document',d.document);end if;
 if i.data->>'officialNumber' is not null then
   return jsonb_build_object('state','issued','document',i.data||jsonb_build_object('id',i.id));
 end if;
 if not panel_company_billing_approved(p_user,i.data->'buyer') then
   return jsonb_build_object('state','profile-required');
 end if;
 if i.data->>'status' not in ('Unpaid','Overdue','Paid') then raise exception 'Invoice not eligible';end if;
 select data into seller from panel_financial_seller where active;
 if seller->>'kind'='company' and panel_buyer_official_complete(seller)
   and (seller->>'phone') ~ '^[+]?[0-9]{7,15}$' and nullif(btrim(seller->>'email'),'') is not null then
   seller:=jsonb_build_object('company',seller->>'company','nationalId',seller->>'nationalId',
      'registrationNumber',seller->>'registrationNumber','economicCode',seller->>'economicCode',
      'address',seller->>'address','postalCode',seller->>'postalCode','email',seller->>'email','phone',seller->>'phone');
 else seller:=null;end if;
 doc:=jsonb_strip_nulls(jsonb_build_object('id',i.id,'issueDate',i.data->'issueDate','dueDate',i.data->'dueDate',
   'status',i.data->'status','currency',i.data->'currency','items',i.data->'items','tax',i.data->'tax',
   'discount',i.data->'discount','discountDetails',i.data->'discountDetails','buyer',i.data->'buyer','seller',seller,'officialDraft',true));
 insert into panel_official_documents(invoice_id,user_id,document) values(i.id,p_user,doc)
 on conflict(invoice_id) do update set document=excluded.document where panel_official_documents.state='draft' returning * into d;
 ready:=seller is not null and i.data->>'status'='Paid' and exists(
   select 1 from panel_payment_settlements s where s.user_id=p_user and s.invoice_id=i.id and s.amount_toman=i.settled_toman);
 return jsonb_build_object('id',d.id,'state','draft','ready',ready,'document',d.document);
end $$;
revoke all on function public.panel_prepare_official_document(uuid,uuid) from public,anon,authenticated;
grant execute on function public.panel_prepare_official_document(uuid,uuid) to service_role;

create function public.panel_finalize_official_document(p_user uuid,p_document uuid,p_number text,p_verification text,p_snapshot jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare d panel_official_documents; i panel_invoices;
begin
 select * into d from panel_official_documents where id=p_document and user_id=p_user;
 if not found then raise exception 'Document unavailable';end if;
 select * into i from panel_invoices where id=d.invoice_id and user_id=p_user for update;
 select * into d from panel_official_documents where id=p_document and user_id=p_user for update;
 if d.state='issued' then
   if d.official_number is distinct from p_number or d.verification_reference is distinct from p_verification
     then raise exception 'Issued document is immutable';end if;
   return d.document;
 end if;
 if d.document is distinct from p_snapshot or jsonb_typeof(d.document->'seller') is distinct from 'object'
   or not panel_company_billing_approved(p_user,d.document->'buyer')
   or i.data->>'status' is distinct from 'Paid' or d.document->>'status' is distinct from 'Paid'
   or not exists(select 1 from panel_payment_settlements s where s.invoice_id=i.id and s.user_id=p_user and s.amount_toman=i.settled_toman)
   or p_number is null or p_number !~ '^[A-Za-z0-9][A-Za-z0-9_/-]{3,79}$'
   or length(btrim(coalesce(p_verification,''))) not between 8 and 180
   then raise exception 'Verified issuance prerequisites are incomplete';end if;
 update panel_official_documents set state='issued',official_number=p_number,verification_reference=p_verification,
   issued_at=now(),document=(document-'officialDraft')||jsonb_build_object('officialNumber',p_number,'officialIssuedAt',now())
 where id=d.id returning * into d;
 insert into panel_requests(user_id,kind,status,data) values(p_user,'official-document-issued','confirmed',
   jsonb_build_object('invoiceId',i.id,'documentId',d.id,'officialNumber',p_number));
 return d.document;
end $$;
revoke all on function public.panel_finalize_official_document(uuid,uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.panel_finalize_official_document(uuid,uuid,text,text,jsonb) to service_role;

-- Disable the superseded ticket-creating entry point; previously stored tickets remain intact.
create or replace function public.panel_official_request(p_user uuid,p_invoice uuid,p_profile jsonb)
returns bigint language plpgsql security definer set search_path=public,pg_temp as $$
begin raise exception 'Use the official document workflow';end $$;
