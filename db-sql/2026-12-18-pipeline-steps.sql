-- 18 Dec, part 3: application drop-off (which step people reach) + onboarding task tick. Additive only.
create table if not exists public.pipeline_steps (
  id       bigint generated always as identity primary key,
  visit    text not null check (visit ~ '^[a-z0-9]{8,24}$'),   -- random id per browser tab, nothing personal
  step     smallint not null check (step between 0 and 5),     -- 0 opened, 1..4 reached that step, 5 submitted
  code     text,                                               -- tracked link, if any
  at       timestamptz not null default now(),
  unique (visit, step)
);
create index if not exists pipeline_steps_at_idx on public.pipeline_steps(at);

create or replace view public.pipeline_funnel with (security_invoker = true) as
  select step,
         count(*)::int as visits,
         count(*) filter (where at > now() - interval '7 days')::int as visits_7d
  from public.pipeline_steps group by step order by step;

alter table public.pipeline_people add column if not exists task_done_at timestamptz;

alter table public.pipeline_steps enable row level security;
revoke all on public.pipeline_steps, public.pipeline_funnel from anon, authenticated;
grant all on public.pipeline_steps, public.pipeline_funnel to service_role;
