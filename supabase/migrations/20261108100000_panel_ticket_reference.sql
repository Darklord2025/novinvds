alter table public.panel_tickets
 add constraint panel_ticket_owner_identity unique (user_id,id),
 add column reference_ticket_id uuid,
 add constraint panel_ticket_not_own_reference check(reference_ticket_id is distinct from id),
 add constraint panel_ticket_reference_fk foreign key(user_id,reference_ticket_id)
   references public.panel_tickets(user_id,id) on delete set null (reference_ticket_id);

create function public.panel_ticket_reference_search(p_user uuid,p_query text)
returns table(id uuid,number bigint,subject text)
language sql stable security definer set search_path=public,pg_temp as $$
 select t.id,t.number,t.subject from panel_tickets t
 where t.user_id=p_user and (
   nullif(btrim(p_query),'') is null or
   (p_query ~ '^[0-9]+$' and starts_with(t.number::text,p_query)) or
   strpos(lower(t.subject),lower(left(p_query,100)))>0
 )
 order by (t.number::text=p_query) desc,t.number desc limit 12;
$$;
revoke all on function public.panel_ticket_reference_search(uuid,text) from public,anon,authenticated;
grant execute on function public.panel_ticket_reference_search(uuid,text) to service_role;
