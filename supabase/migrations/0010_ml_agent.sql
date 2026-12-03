-- ML-агент: черновики встреч теперь собирает собственная модель (src/lib/ml),
-- в аналитике запросов к агенту появляется источник 'ml'.
begin;

alter table public.agent_requests drop constraint if exists agent_requests_source_check;
alter table public.agent_requests
  add constraint agent_requests_source_check check (source in ('ai', 'fallback', 'ml'));

commit;
