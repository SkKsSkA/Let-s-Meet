begin;

alter table public.events add column schedule_change jsonb;

create function public.record_event_schedule_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  time_changed boolean;
  place_changed boolean;
begin
  if tg_op = 'INSERT' then
    new.schedule_change := null;
  else
    time_changed := new.starts_at is distinct from old.starts_at;
    place_changed := (new.location_name, new.address) is distinct from (old.location_name, old.address);

    new.schedule_change := case when time_changed or place_changed then
      jsonb_build_object('at', statement_timestamp(), 'time', time_changed, 'place', place_changed)
    else old.schedule_change end;
  end if;
  return new;
end;
$$;

create trigger record_event_schedule_change
before insert or update on public.events
for each row execute function public.record_event_schedule_change();

-- Keep the existing invitation response and add only the latest public change notice.
alter function public.get_event_public(text, uuid) rename to get_event_public_details;
revoke execute on function public.get_event_public_details(text, uuid) from public, anon, authenticated;

create function public.get_event_public(p_slug text, p_guest_key uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.get_event_public_details(p_slug, p_guest_key)
         || jsonb_build_object('schedule_change', e.schedule_change)
  from public.events e
  where e.slug = p_slug;
$$;

revoke execute on function public.get_event_public(text, uuid) from public;
grant execute on function public.get_event_public(text, uuid) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
commit;
