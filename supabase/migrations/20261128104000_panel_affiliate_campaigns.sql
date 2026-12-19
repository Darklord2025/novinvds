-- Additional codes share the existing signup attribution and commission ledger.
create table public.panel_affiliate_campaigns(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.panel_affiliates(user_id) on delete cascade,
  code text not null unique default ('NVC-' || upper(replace(gen_random_uuid()::text,'-','')))
    check (code ~ '^NVC-[A-F0-9]{32}$'),
  label text not null check (length(trim(label)) between 1 and 80),
  enabled boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
alter table public.panel_referrals add column campaign_id uuid references public.panel_affiliate_campaigns(id) on delete set null;
create index panel_referral_campaign_signups on public.panel_referrals(campaign_id) where campaign_id is not null;
alter table public.panel_affiliate_campaigns enable row level security;
revoke all on public.panel_affiliate_campaigns from public,anon,authenticated;

create or replace function public.panel_record_referral()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare
  sponsor uuid;
  campaign uuid;
  referral text := new.raw_user_meta_data->>'referral_code';
begin
  if referral ~ '^NVC-[A-F0-9]{32}$' then
    select c.user_id,c.id into sponsor,campaign from panel_affiliate_campaigns c
      join panel_affiliates a using(user_id)
      where c.code=referral and c.enabled and (c.expires_at is null or c.expires_at>clock_timestamp())
        and a.data->>'approved'='true';
  end if;
  if sponsor is null then
    select user_id into sponsor from panel_affiliates where data->>'code'=referral;
  end if;
  if sponsor is not null and sponsor<>new.id then
    insert into panel_referrals(referred_id,sponsor_id,campaign_id) values(new.id,sponsor,campaign)
      on conflict do nothing;
  end if;
  return new;
end;
$$;

create function public.panel_affiliate_campaign_save_v1(p_user uuid,p_id uuid,p_label text,p_enabled boolean,p_expires timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  identifier uuid;
begin
  if p_label is null or length(trim(p_label)) not between 1 and 80 or p_enabled is null
     or (p_expires is not null and p_expires<=clock_timestamp() and p_enabled)
     then raise exception 'Invalid campaign settings'; end if;
  perform pg_advisory_xact_lock(hashtextextended('affiliate:'||p_user::text,0));
  if not exists(select 1 from public.panel_affiliates where user_id=p_user and data->>'approved'='true')
    then raise exception 'Approved affiliate program required'; end if;
  if p_id is null then
    if (select count(*) from public.panel_affiliate_campaigns where user_id=p_user)>=50
      then raise exception 'Campaign capacity reached'; end if;
    insert into public.panel_affiliate_campaigns(user_id,label,enabled,expires_at)
      values(p_user,trim(p_label),p_enabled,p_expires) returning id into identifier;
  else
    update public.panel_affiliate_campaigns set label=trim(p_label),enabled=p_enabled,expires_at=p_expires
      where id=p_id and user_id=p_user returning id into identifier;
    if not found then raise exception 'Campaign unavailable'; end if;
  end if;
  return identifier;
end;
$$;

create function public.panel_affiliate_campaigns_v1(p_user uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'approved',exists(select 1 from public.panel_affiliates a where a.user_id=p_user and a.data->>'approved'='true'),
    'campaigns',coalesce(jsonb_agg(jsonb_build_object('id',c.id,'code',c.code,'label',c.label,
      'enabled',c.enabled,'expiresAt',c.expires_at,'signups',stats.signups,
      'conversions',stats.conversions,'commissionToman',stats.commission) order by c.created_at desc),'[]'::jsonb)
  )
  from public.panel_affiliate_campaigns c
  cross join lateral (
    select count(*) as signups,
      count(*) filter(where r.paid) as conversions,coalesce(sum(r.commission),0) as commission
    from (
      select exists(select 1 from public.panel_payment_settlements p
        where p.user_id=ref.referred_id) as paid,
        (select coalesce(sum(l.amount_toman),0) from public.panel_invoices i
          join public.panel_ledger l on l.provider_reference='affiliate:'||i.id::text
          where i.user_id=ref.referred_id and l.user_id=c.user_id and l.wallet_kind='commission'
            and l.category='affiliate' and l.status='confirmed') as commission
      from public.panel_referrals ref where ref.campaign_id=c.id and ref.sponsor_id=c.user_id
    ) r
  ) stats
  where c.user_id=p_user;
$$;

revoke all on function public.panel_affiliate_campaign_save_v1(uuid,uuid,text,boolean,timestamptz),
  public.panel_affiliate_campaigns_v1(uuid) from public,anon,authenticated;
grant execute on function public.panel_affiliate_campaign_save_v1(uuid,uuid,text,boolean,timestamptz),
  public.panel_affiliate_campaigns_v1(uuid) to service_role;
