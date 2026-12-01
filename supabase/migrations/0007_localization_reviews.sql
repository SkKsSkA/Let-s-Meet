-- QazLingua: журнал правок переводов.
-- Gemini или редактор предлагает вариант, владелец одобряет или отклоняет.
-- Одобренные правки выгружаются патчем и применяются командой `npm run i18n:apply`,
-- поэтому тексты сайта по-прежнему живут в коде и проходят проверку в CI.
begin;

create table if not exists public.localization_reviews (
  id uuid primary key default gen_random_uuid(),
  locale text not null check (locale in ('ru', 'kk', 'en')),
  message_key text not null check (message_key ~ '^[A-Za-z0-9_]{1,80}$'),
  before_text text not null check (char_length(before_text) <= 2000),
  after_text text not null check (char_length(after_text) between 1 and 2000),
  rules text[] not null default '{}',
  source text not null check (source in ('gemini', 'auto', 'manual')),
  status text not null check (status in ('approved', 'rejected')),
  reviewer_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists localization_reviews_created_idx
  on public.localization_reviews (created_at desc);

-- Доступ только с сервера (service role) после проверки ANALYTICS_OWNER_ID.
alter table public.localization_reviews enable row level security;
revoke all on public.localization_reviews from anon, authenticated;
grant select, insert on public.localization_reviews to service_role;

commit;
