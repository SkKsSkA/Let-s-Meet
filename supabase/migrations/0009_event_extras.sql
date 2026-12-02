begin;

alter table public.events
  add column agenda text not null default '' check (char_length(agenda) <= 1600),
  add column guest_question text not null default '' check (char_length(guest_question) <= 160),
  add column album_open boolean not null default false;
alter table public.rsvps
  add column guest_answer text not null default '' check (char_length(guest_answer) <= 280),
  add column answered_question text not null default '' check (char_length(answered_question) <= 160);

create or replace function public.get_event_public(p_slug text, p_guest_key uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.get_event_public_details(p_slug, p_guest_key) || jsonb_build_object(
    'schedule_change', e.schedule_change,
    'agenda', e.agenda,
    'guest_question', e.guest_question,
    'guest_answer', case when e.guest_question <> '' then coalesce((select r.guest_answer
      from public.rsvps r where r.event_id = e.id and r.guest_key = p_guest_key
        and r.answered_question = e.guest_question), '') else '' end,
    'album_open', e.album_open and e.starts_at <= now()
  )
  from public.events e where e.slug = p_slug;
$$;

create function public.submit_rsvp_with_answer(p_slug text, p_guest_key uuid, p_name text,
  p_status text, p_question text, p_answer text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.events%rowtype;
begin
  select * into target from public.events where slug = p_slug for share;
  if not found then raise exception 'event not found'; end if;
  if p_question is distinct from target.guest_question then
    raise exception 'question changed' using errcode = '40001';
  end if;
  perform public.submit_rsvp(p_slug, p_guest_key, p_name, p_status);
  update public.rsvps set
    guest_answer = case when target.guest_question <> '' then left(btrim(coalesce(p_answer,'')),280) else '' end,
    answered_question = target.guest_question
  where event_id = target.id and guest_key = p_guest_key;
end;
$$;
revoke execute on function public.submit_rsvp_with_answer(text,uuid,text,text,text,text) from public;
grant execute on function public.submit_rsvp_with_answer(text,uuid,text,text,text,text) to anon, authenticated;

create table public.event_team_invites (
  token uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  invitee_email text not null check (char_length(invitee_email) between 3 and 254 and invitee_email = lower(btrim(invitee_email))),
  role text not null check (role in ('guests', 'items')),
  unique (event_id, invitee_email, role)
);
alter table public.event_team_invites enable row level security;
revoke all on public.event_team_invites from public, anon, authenticated;
grant select, insert, delete on public.event_team_invites to authenticated;
create policy "Event owner manages team invites" on public.event_team_invites for all to authenticated
  using (exists (select 1 from public.events where id = event_id and host_id = auth.uid()))
  with check (exists (select 1 from public.events where id = event_id and host_id = auth.uid()));

create function public.team_event(p_token uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', e.title, 'role', i.role, 'slug', e.slug,
    'rsvps', case when i.role = 'guests' then coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'guest_name', r.guest_name, 'status', r.status,
        'guest_answer', case when e.guest_question <> '' and r.answered_question = e.guest_question then r.guest_answer else '' end)
        order by r.created_at, r.id) from public.rsvps r where r.event_id = e.id
    ), '[]'::jsonb) else '[]'::jsonb end,
    'question', case when i.role = 'guests' then e.guest_question else '' end,
    'items', case when i.role = 'items' then coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'label', b.label, 'taken_by', b.taken_by)
        order by b.created_at, b.id) from public.bring_items b where b.event_id = e.id
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  from public.event_team_invites i join public.events e on e.id = i.event_id
  join auth.users u on u.id = auth.uid() and lower(u.email) = i.invitee_email
  where i.token = p_token and u.email_confirmed_at is not null;
$$;

create function public.team_edit_item(p_token uuid, p_item_id uuid, p_label text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_event uuid;
begin
  select i.event_id into v_event
  from public.event_team_invites i
  join auth.users u on u.id = auth.uid() and lower(u.email) = i.invitee_email
  where i.token = p_token and i.role = 'items' and u.email_confirmed_at is not null
  for share of i;
  if not found then raise exception 'access denied' using errcode = '42501'; end if;
  if p_item_id is null then
    insert into public.bring_items(event_id,label) values (v_event,left(btrim(p_label),80));
  else
    delete from public.bring_items where id = p_item_id and event_id = v_event;
  end if;
end;
$$;
revoke execute on function public.team_event(uuid), public.team_edit_item(uuid,uuid,text) from public, anon;
grant execute on function public.team_event(uuid), public.team_edit_item(uuid,uuid,text) to authenticated;

create table public.event_photos (
  id uuid primary key,
  event_id uuid not null references public.events(id) on delete cascade,
  object_path text not null unique,
  guest_key uuid not null,
  created_at timestamptz not null default now()
);
create index on public.event_photos (event_id);
alter table public.event_photos enable row level security;
revoke all on public.event_photos from public, anon, authenticated;
grant select, insert, delete on public.event_photos to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-photos','event-photos',false,3145728,array['image/jpeg','image/png','image/webp']);

create function public.register_event_photo(p_event_id uuid, p_photo_id uuid, p_guest_key uuid, p_path text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.events where id = p_event_id and album_open and starts_at <= now() for update;
  if not found or not exists (select 1 from public.rsvps where event_id = p_event_id and guest_key = p_guest_key) then
    return false;
  end if;
  if (select count(*) from public.event_photos where event_id = p_event_id) >= 30
    or (select count(*) from public.event_photos where event_id = p_event_id and guest_key = p_guest_key) >= 6 then
    return false;
  end if;
  insert into public.event_photos (id,event_id,object_path,guest_key) values (p_photo_id,p_event_id,p_path,p_guest_key);
  return true;
end;
$$;
revoke execute on function public.register_event_photo(uuid,uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.register_event_photo(uuid,uuid,uuid,text) to service_role;

notify pgrst, 'reload schema';
commit;
