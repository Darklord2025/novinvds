create table public.panel_loyalty_settings(singleton boolean primary key default true check(singleton),
 qualifying_days int not null default 365 check(qualifying_days between 30 and 1095));
insert into public.panel_loyalty_settings default values;
create table public.panel_loyalty_levels(id text primary key, rank int not null unique,
 threshold bigint not null unique check(threshold>=0), title jsonb not null);
insert into public.panel_loyalty_levels values
 ('base',0,0,'{"fa":"پایه","en":"Base"}'),('silver',1,50,'{"fa":"نقره‌ای","en":"Silver"}'),
 ('gold',2,150,'{"fa":"طلایی","en":"Gold"}'),('platinum',3,400,'{"fa":"پلاتینیوم","en":"Platinum"}');
create table public.panel_loyalty_rules(
 event text primary key check(event in ('purchase','renewal','referral','tenure','profile','survey','campaign')),
 active boolean not null default false, points int not null check(points between 1 and 10000),
 toman_per_unit bigint check(toman_per_unit>0), max_points int not null default 1000 check(max_points between 1 and 10000)
);
insert into public.panel_loyalty_rules(event,active,points,toman_per_unit) values
 ('purchase',true,1,100000),('renewal',true,1,100000),('referral',true,5,null),
 ('tenure',false,5,null),('profile',false,5,null),('survey',false,2,null),('campaign',false,5,null);
create table public.panel_loyalty_ledger(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 event text not null, event_id text not null, type text not null check(type in ('earn','spend','reversal','restore')),
 points bigint not null check(points<>0), note text, evidence text, at timestamptz not null default now(),
 qualified_at timestamptz, reverses uuid unique references public.panel_loyalty_ledger(id),
 unique(user_id,event,event_id,type),
 check((type in ('earn','restore') and points>0) or (type in ('spend','reversal') and points<0))
);
create index panel_loyalty_ledger_owner on public.panel_loyalty_ledger(user_id,at desc);
create table public.panel_loyalty_rewards(
 id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('access','billing','service')),
 title jsonb not null, body jsonb not null, points bigint not null check(points>0), min_rank int not null default 0,
 stock int check(stock>=0), per_user int not null default 1 check(per_user between 1 and 100),
 active boolean not null default false, starts_at timestamptz not null default now(),
 ends_at timestamptz check(ends_at is null or ends_at>starts_at),
 validity_days int check(validity_days between 1 and 365)
);
create table public.panel_loyalty_claims(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 reward_id uuid not null references public.panel_loyalty_rewards(id), request_key uuid not null,
 title jsonb not null, cost bigint not null check(cost>0),
 state text not null default 'claimed' check(state in ('claimed','fulfilled','cancelled')),
 created_at timestamptz not null default now(),expires_at timestamptz,resolved_at timestamptz,
 evidence text,unique(user_id,request_key)
);
create index panel_loyalty_claims_owner on public.panel_loyalty_claims(user_id,created_at desc);
create index panel_loyalty_claims_reward on public.panel_loyalty_claims(reward_id,state);
do $$
declare name text;
begin
 foreach name in array array['panel_loyalty_settings','panel_loyalty_levels','panel_loyalty_rules','panel_loyalty_ledger','panel_loyalty_rewards','panel_loyalty_claims'] loop
   execute format('alter table public.%I enable row level security',name);
   execute format('revoke all on public.%I from public,anon,authenticated,service_role',name);
   execute format('grant select on public.%I to service_role',name);
 end loop;
end $$;
grant insert,update on public.panel_loyalty_settings,public.panel_loyalty_levels,public.panel_loyalty_rules,public.panel_loyalty_rewards to service_role;

create function public.panel_record_loyalty_event(p_user uuid,p_kind text,p_event text,p_amount bigint,p_evidence text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare r panel_loyalty_rules; units bigint; value bigint; ledger_id uuid;
begin
 if length(btrim(coalesce(p_event,''))) not between 1 and 180 or length(btrim(coalesce(p_evidence,''))) not between 8 and 180
   then raise exception 'Verified loyalty evidence required';end if;
 perform pg_advisory_xact_lock(hashtextextended('loyalty:'||p_user::text,0));
 select * into r from panel_loyalty_rules where event=p_kind and active;
 if not found then return null;end if;
 units:=case when r.toman_per_unit is null then 1 else greatest(0,coalesce(p_amount,0))/r.toman_per_unit end;
 value:=least(r.max_points,least(units,10000)*r.points);
 if value<=0 then return null;end if;
 insert into panel_loyalty_ledger(user_id,event,event_id,type,points,qualified_at,evidence)
  values(p_user,p_kind,p_event,'earn',value,now(),p_evidence) on conflict do nothing returning id into ledger_id;
 if ledger_id is null then select id into ledger_id from panel_loyalty_ledger where user_id=p_user and event=p_kind and event_id=p_event and type='earn';end if;
 return ledger_id;
end $$;

create function public.panel_reverse_loyalty_event(p_earn uuid,p_reason text,p_evidence text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare e panel_loyalty_ledger;
begin
 select * into e from panel_loyalty_ledger where id=p_earn and type='earn';
 if not found or p_reason is null or p_reason not in ('refund','cancellation','fraud','correction')
   or length(btrim(coalesce(p_evidence,''))) not between 8 and 180 then raise exception 'Verified reversal required';end if;
 perform pg_advisory_xact_lock(hashtextextended('loyalty:'||e.user_id::text,0));
 insert into panel_loyalty_ledger(user_id,event,event_id,type,points,note,evidence,qualified_at,reverses)
 values(e.user_id,e.event,e.event_id,'reversal',-e.points,p_reason,p_evidence,e.qualified_at,e.id) on conflict do nothing;
end $$;

create function public.panel_loyalty_snapshot(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare days int; balance bigint; qualified bigint; current_level panel_loyalty_levels; next_level panel_loyalty_levels;
begin
 select qualifying_days into days from panel_loyalty_settings;
 select coalesce(sum(points),0),greatest(0,coalesce(sum(points) filter(where qualified_at>=now()-make_interval(days=>days)),0))
   into balance,qualified from panel_loyalty_ledger where user_id=p_user;
 select * into current_level from panel_loyalty_levels where threshold<=qualified order by threshold desc limit 1;
 select * into next_level from panel_loyalty_levels where threshold>qualified order by threshold limit 1;
 return jsonb_build_object('balance',greatest(0,balance),'qualifying',qualified,'qualifyingDays',days,
   'level',to_jsonb(current_level),'next',case when next_level.id is not null then to_jsonb(next_level) end,
   'rules',coalesce((select jsonb_agg(to_jsonb(r)) from panel_loyalty_rules r where active),'[]'::jsonb),
   'history',coalesce((select jsonb_agg(to_jsonb(x) order by at desc,id desc) from (
      select id,event,type,points,note,at from panel_loyalty_ledger where user_id=p_user order by at desc,id desc limit 100) x),'[]'::jsonb),
   'rewards',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'title',r.title,'body',r.body,'points',r.points,
      'kind',r.kind,'minRank',r.min_rank,'endsAt',r.ends_at,'validityDays',r.validity_days,
      'available',r.kind='access' and r.min_rank<=current_level.rank and balance>=r.points and
        (r.stock is null or r.stock>(select count(*) from panel_loyalty_claims c where c.reward_id=r.id and c.state<>'cancelled')) and
        r.per_user>(select count(*) from panel_loyalty_claims c where c.reward_id=r.id and c.user_id=p_user and c.state<>'cancelled'))
      order by r.points,r.id) from panel_loyalty_rewards r where r.active and r.starts_at<=now() and (r.ends_at is null or r.ends_at>now())),'[]'::jsonb),
   'claims',coalesce((select jsonb_agg(to_jsonb(x) order by created_at desc,id desc) from (
      select id,title,cost,state,created_at,expires_at from panel_loyalty_claims where user_id=p_user order by created_at desc,id desc limit 100) x),'[]'::jsonb));
end $$;

create function public.panel_claim_loyalty_reward(p_user uuid,p_reward uuid,p_key uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare r panel_loyalty_rewards; c panel_loyalty_claims; summary jsonb;
begin
 if p_key is null then raise exception 'Request key required';end if;
 perform pg_advisory_xact_lock(hashtextextended('loyalty:'||p_user::text,0));
 select * into c from panel_loyalty_claims where user_id=p_user and request_key=p_key;
 if found then
   if c.reward_id<>p_reward then raise exception 'Request key mismatch';end if;
   return c.id;
 end if;
 select * into r from panel_loyalty_rewards where id=p_reward and active and starts_at<=now() and (ends_at is null or ends_at>now()) for update;
 if not found or r.kind<>'access' then raise exception 'Reward unavailable';end if;
 summary:=panel_loyalty_snapshot(p_user);
 if not coalesce((select (x->>'available')::boolean from jsonb_array_elements(summary->'rewards') x where x->>'id'=r.id::text),false)
   then raise exception 'Reward unavailable';end if;
 insert into panel_loyalty_claims(user_id,reward_id,request_key,title,cost,expires_at)
 values(p_user,r.id,p_key,r.title,r.points,case when r.validity_days is not null then now()+make_interval(days=>r.validity_days) end) returning * into c;
 insert into panel_loyalty_ledger(user_id,event,event_id,type,points)
 values(p_user,'reward',c.id::text,'spend',-r.points);
 return c.id;
end $$;

create function public.panel_resolve_loyalty_claim(p_claim uuid,p_state text,p_evidence text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare c panel_loyalty_claims;
begin
 if p_state is null or p_state not in ('fulfilled','cancelled') or length(btrim(coalesce(p_evidence,''))) not between 8 and 180
   then raise exception 'Verified claim resolution required';end if;
 select * into c from panel_loyalty_claims where id=p_claim;
 if not found then raise exception 'Claim unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('loyalty:'||c.user_id::text,0));
 select * into c from panel_loyalty_claims where id=p_claim for update;
 if c.state=p_state then return;end if;
 if c.state<>'claimed' then raise exception 'Claim already resolved';end if;
 if p_state='fulfilled' and c.expires_at<=now() then raise exception 'Reward has expired';end if;
 update panel_loyalty_claims set state=p_state,evidence=p_evidence,resolved_at=now() where id=p_claim;
 if p_state='cancelled' then
   insert into panel_loyalty_ledger(user_id,event,event_id,type,points,note,evidence)
   values(c.user_id,'reward',c.id::text,'restore',c.cost,'reward-cancelled',p_evidence);
 end if;
end $$;

create function public.panel_loyalty_purchase() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare i jsonb; net bigint; sponsor uuid;
begin
 select data into i from panel_invoices where id=new.invoice_id and user_id=new.user_id;
 if i ? 'quoteReference' and not (i ? 'renewal') then
   net:=greatest(0,new.amount_toman-coalesce((i->>'tax')::bigint,0));
   perform panel_record_loyalty_event(new.user_id,'purchase',new.invoice_id::text,net,left('payment:'||new.payment_reference,180));
   select sponsor_id into sponsor from panel_referrals where referred_id=new.user_id;
   if sponsor is not null then
     perform panel_record_loyalty_event(sponsor,'referral',new.user_id::text,net,left('payment:'||new.payment_reference,180));
   end if;
 end if;
 return new;
end $$;
create trigger panel_loyalty_purchase after insert on public.panel_payment_settlements
 for each row execute function public.panel_loyalty_purchase();

create function public.panel_loyalty_domain_renewal() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare net bigint;
begin
 if new.state='renewed' and old.state<>'renewed' then
   select greatest(0,settled_toman-coalesce((data->>'tax')::bigint,0)) into net from panel_invoices
    where id=new.invoice_id and user_id=new.user_id;
   perform panel_record_loyalty_event(new.user_id,'renewal',new.id::text,net,left('registrar:'||new.registrar_reference,180));
 end if;
 return new;
end $$;
create trigger panel_loyalty_domain_renewal after update of state on public.panel_domain_renewal_jobs
 for each row execute function public.panel_loyalty_domain_renewal();

revoke all on function public.panel_record_loyalty_event(uuid,text,text,bigint,text),
 public.panel_reverse_loyalty_event(uuid,text,text),public.panel_loyalty_snapshot(uuid),
 public.panel_claim_loyalty_reward(uuid,uuid,uuid),public.panel_resolve_loyalty_claim(uuid,text,text),
 public.panel_loyalty_purchase(),public.panel_loyalty_domain_renewal() from public,anon,authenticated;
grant execute on function public.panel_record_loyalty_event(uuid,text,text,bigint,text),
 public.panel_reverse_loyalty_event(uuid,text,text),public.panel_loyalty_snapshot(uuid),
 public.panel_claim_loyalty_reward(uuid,uuid,uuid),public.panel_resolve_loyalty_claim(uuid,text,text) to service_role;
