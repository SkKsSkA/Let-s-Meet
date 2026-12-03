-- Выгрузка реальной истории встреч для переобучения планировщика (ml/train_planner.py).
-- Запустить в Supabase → SQL Editor → Download CSV → сохранить как ml/data/history.csv.
-- Пока нет отметок «кто пришёл», цель — доля ответивших «приду» среди всех ответивших.
-- Когда отметки появятся (таблица rsvp_attendance), attended берётся из них.
select
  e.kind,
  (e.starts_at at time zone 'Asia/Almaty')::date                         as date,
  extract(dow from e.starts_at at time zone 'Asia/Almaty')::int           as dow,
  extract(hour from e.starts_at at time zone 'Asia/Almaty')::int          as hour,
  case
    when e.location_name ~* 'антикафе' then 'anticafe'
    when e.location_name ~* 'кафе|кофейн|кофехан|coffee' then 'cafe'
    when e.location_name ~* 'ресторан|мейрамхана' then 'restaurant'
    when e.location_name ~* 'бар|клуб|караоке' then 'bar'
    when e.location_name ~* 'лофт|loft' then 'loft'
    when e.location_name ~* 'библиотек|кітапхана' then 'library'
    when e.location_name ~* 'парк|саябақ|набережн|жағалау' then 'park'
    when e.location_name ~* 'озер|көл|гор|тау|медеу|дач|саяжай' then 'nature'
    when e.location_name ~* 'офис|кеңсе|коворкинг' then 'coworking'
    when e.location_name ~* 'дома|үйде|квартир' then 'home'
    else 'cafe'
  end                                                                       as venue,
  coalesce(e.goal_amount / nullif(greatest(count(r.id), 1), 0), 0)::int    as budget,
  count(r.id)::int                                                          as invited,
  greatest(0, ((e.starts_at at time zone 'Asia/Almaty')::date - (e.created_at at time zone 'Asia/Almaty')::date))::int as lead_days,
  extract(month from e.starts_at at time zone 'Asia/Almaty')::int         as month,
  coalesce(sum(case when a.attended then 1 else 0 end) filter (where a.rsvp_id is not null),
           count(r.id) filter (where r.status = 'yes'))::int                as attended
from public.events e
join public.rsvps r on r.event_id = e.id
left join public.rsvp_attendance a on a.rsvp_id = r.id
where e.starts_at < now()
group by e.id
having count(r.id) >= 3
order by date;
