-- Public views expose only customer-facing request fields. Reconciliation retains its current private evidence.
create function public.panel_funding_detail_v1(p_user uuid,p_request uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'id',r.id,
    'status',case when r.status='awaiting_payment' and
      (r.data->>'expiresAt')::timestamptz<=now() then 'expired' else r.status end,
    'method',case when r.kind='wallet-gateway' then 'gateway' else r.data->>'method' end,
    'amountToman',r.data->'amountToman','paymentCode',r.data->>'paymentCode',
    'createdAt',r.created_at,'updatedAt',greatest(r.created_at,
      (r.data->>'statusUpdatedAt')::timestamptz,(r.data->>'receiptSubmittedAt')::timestamptz,
      (r.data->>'settledAt')::timestamptz,review.at,settlement.at),
    'expiresAt',r.data->>'expiresAt','reference',coalesce(r.data->>'reference',
      case when r.kind='wallet-gateway' and r.status='settled'
        then regexp_replace(settlement.external_id,'^gateway:[^:]+:','') else null end),
    'destinationName',coalesce(r.data->'destinationSnapshot'->>'name',
      case when r.kind='wallet-gateway' then gateway.label else bank.destination_label end),
    'beneficiary',r.data->'destinationSnapshot'->>'beneficiary',
    'rejectionReason',case when r.status='rejected' then r.data->>'publicRejectionReason' else null end,
    'destination',case when r.status='awaiting_payment' and (r.data->>'expiresAt')::timestamptz>now()
      then r.data->'destinationSnapshot' else null end
  )
  from public.panel_requests r
  left join public.panel_bank_review_log review on review.request_id=r.id
  left join public.panel_bank_reconciliations settlement on settlement.request_id=r.id
  left join public.panel_funding_gateways gateway on gateway.id=r.data->>'gateway'
  left join public.panel_bank_methods bank on bank.method=r.data->>'method' and bank.destination_reference=r.data->>'destination'
  where r.id=p_request and r.user_id=p_user and r.kind in ('bank-deposit','wallet-gateway');
$$;

create function public.panel_funding_status_time_v1() returns trigger
language plpgsql set search_path='' as $$
begin
  new.data := new.data || jsonb_build_object('statusUpdatedAt',clock_timestamp());
  return new;
end;
$$;
create trigger panel_funding_status_time_v1 before update of status on public.panel_requests
  for each row when (old.status is distinct from new.status and new.kind in ('bank-deposit','wallet-gateway'))
  execute function public.panel_funding_status_time_v1();

create function public.panel_reject_bank_with_reason_v1(p_reviewer uuid,p_request uuid,p_evidence text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_reason is null or p_reason not in ('amount_mismatch','account_mismatch','evidence_unverified') then
    raise exception 'A supported rejection reason is required';
  end if;
  if not exists(select 1 from public.panel_requests where id=p_request and kind='bank-deposit') then
    raise exception 'Bank deposit unavailable';
  end if;
  perform public.panel_review_bank_v1(p_reviewer,p_request,'rejected',p_evidence);
  update public.panel_requests set data=data||jsonb_build_object('publicRejectionReason',p_reason)
    where id=p_request and kind='bank-deposit' and status='rejected' and not (data ? 'publicRejectionReason');
end;
$$;

alter table public.panel_inventory
  add column panel_properties jsonb not null default '{}'::jsonb;

-- Previously quoted IP transfers cannot be queued without an explicit network scope.
create function public.panel_require_ip_scope_v1() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.kind='ip-operation' and new.status in ('pending','awaiting_funds') and new.data->>'mode'='reassign'
    and nullif(new.data->'sourceIdentity'->>'networkScopeId','') is null then
    raise exception 'An explicit verified IP network scope is required';
  end if;
  return new;
end;
$$;
create trigger panel_require_ip_scope_v1 before insert or update of status on public.panel_requests
  for each row execute function public.panel_require_ip_scope_v1();

revoke all on function public.panel_funding_detail_v1(uuid,uuid),
  public.panel_funding_status_time_v1(),public.panel_reject_bank_with_reason_v1(uuid,uuid,text,text),public.panel_require_ip_scope_v1()
  from public,anon,authenticated;
grant execute on function public.panel_funding_detail_v1(uuid,uuid),
  public.panel_reject_bank_with_reason_v1(uuid,uuid,text,text) to service_role;
