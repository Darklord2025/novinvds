insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('panel-ticket-attachments','panel-ticket-attachments',false,3145728,
   array['image/jpeg','image/png','image/webp','application/pdf','text/plain'])
 on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,
   allowed_mime_types=excluded.allowed_mime_types;

-- Even an unrelated, broadly scoped Storage policy cannot open this bucket.
create policy panel_ticket_files_edge_only on storage.objects as restrictive for all
 to anon,authenticated using (bucket_id <> 'panel-ticket-attachments')
 with check (bucket_id <> 'panel-ticket-attachments');

create table public.panel_ticket_upload_batches(
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 paths text[] not null check(cardinality(paths) between 1 and 5),
 state text not null default 'pending' check(state in ('pending','committed','cleaning')),
 created_at timestamptz not null default now(),
 cleanup_at timestamptz,
 ticket_id uuid references public.panel_tickets(id) on delete set null
);
create index panel_ticket_upload_cleanup on public.panel_ticket_upload_batches(user_id,created_at)
 where state <> 'committed';
alter table public.panel_ticket_upload_batches enable row level security;
revoke all on public.panel_ticket_upload_batches from public,anon,authenticated;
grant all on public.panel_ticket_upload_batches to service_role;

create function public.panel_ticket_write_with_files(p_user uuid,p_batch uuid,p_ticket uuid,
 p_subject text,p_department text,p_context jsonb,p_reference uuid,p_body text,p_files jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare batch panel_ticket_upload_batches; row_id uuid; entry jsonb; message jsonb; verified_paths text[];
begin
 select * into batch from panel_ticket_upload_batches where id=p_batch and user_id=p_user for update;
 if not found or batch.state <> 'pending' then raise exception 'Upload batch unavailable';end if;
 if length(btrim(coalesce(p_body,''))) not between 1 and (case when p_ticket is null then 12000 else 10000 end)
   or jsonb_typeof(p_files) is distinct from 'array'
   or jsonb_array_length(p_files) <> cardinality(batch.paths) then raise exception 'Invalid ticket files';end if;
 select array_agg(v->>'path' order by v->>'path') into verified_paths from jsonb_array_elements(p_files) v;
 if verified_paths is distinct from (select array_agg(path order by path) from unnest(batch.paths) path)
   then raise exception 'Invalid attachment ownership';end if;
 for entry in select value from jsonb_array_elements(p_files) loop
   if (entry->>'path') is distinct from (p_user::text||'/'||p_batch::text||'/'||(entry->>'id'))
      or coalesce(entry->>'id','') !~ '^[0-9a-f-]{36}$' then raise exception 'Invalid attachment path';end if;
 end loop;
 message := jsonb_build_object('body',p_body,'at',now(),'sender','customer','attachments',p_files);
 if p_ticket is null then
   if length(btrim(coalesce(p_subject,''))) not between 3 and 200
     or length(btrim(p_body)) < 5 then raise exception 'Complete ticket details';end if;
   insert into panel_tickets(user_id,subject,department,context,reference_ticket_id,messages)
    values(p_user,p_subject,p_department,p_context,p_reference,jsonb_build_array(message)) returning id into row_id;
 else
   update panel_tickets set status='open',messages=messages||jsonb_build_array(message)
    where id=p_ticket and user_id=p_user and status<>'closed' returning id into row_id;
   if not found then raise exception 'Ticket unavailable or closed';end if;
 end if;
 update panel_ticket_upload_batches set state='committed',ticket_id=row_id where id=p_batch;
 return row_id;
end $$;
revoke all on function public.panel_ticket_write_with_files(uuid,uuid,uuid,text,text,jsonb,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.panel_ticket_write_with_files(uuid,uuid,uuid,text,text,jsonb,uuid,text,jsonb) to service_role;

create function public.panel_claim_expired_ticket_uploads(p_user uuid)
returns table(id uuid,paths text[]) language sql security definer set search_path=public,pg_temp as $$
 update panel_ticket_upload_batches b set state='cleaning',cleanup_at=now()
 where b.id in (
   select c.id from panel_ticket_upload_batches c
   where (p_user is null or c.user_id=p_user) and c.created_at<now()-interval '15 minutes'
     and (c.state='pending' or (c.state='cleaning' and c.cleanup_at<now()-interval '5 minutes'))
   order by c.created_at limit 10 for update skip locked
 ) returning b.id,b.paths;
$$;
revoke all on function public.panel_claim_expired_ticket_uploads(uuid) from public,anon,authenticated;
grant execute on function public.panel_claim_expired_ticket_uploads(uuid) to service_role;
