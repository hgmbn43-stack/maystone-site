-- 18 Dec, part 2: tracked links (maystone.uk/go/<code>) + richer applications. Additive only.
alter table public.pipeline_people add column if not exists link_code text;
alter table public.pipeline_people add column if not exists answers jsonb not null default '{}'::jsonb;

create table if not exists public.pipeline_links (
  code       text primary key check (code ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  platform   text,
  label      text,
  made_by    text,
  created_at timestamptz not null default now()
);

create table if not exists public.pipeline_clicks (
  id        bigint generated always as identity primary key,
  code      text not null,
  referrer  text,          -- host only, e.g. l.instagram.com
  at        timestamptz not null default now()
);
create index if not exists pipeline_clicks_code_idx on public.pipeline_clicks(code, at);

create or replace view public.pipeline_link_stats with (security_invoker = true) as
  select c.code,
         count(*)::int as clicks,
         count(*) filter (where c.at > now() - interval '7 days')::int as clicks_7d,
         (select count(*) from public.pipeline_people p where p.link_code = c.code)::int as applied,
         (select count(*) from public.pipeline_people p where p.link_code = c.code and p.first_sale_at is not null)::int as sold
  from public.pipeline_clicks c group by c.code;

-- stats view gains the link (added at the end, so the existing columns stay as they are)
create or replace view public.pipeline_stats with (security_invoker = true) as
  select id, stage, status, source, campaign, ad, area,
         created_at::date as applied_on, first_sale_at,
         extract(day from coalesce(first_sale_at, now()) - created_at)::int as days_to_first_sale_or_now,
         (select max(case e.to_stage
            when 'booked' then 2 when 'attended' then 3 when 'onboarded' then 4 when 'trial' then 5
            when 'first_sale' then 6 when 'pro' then 7 when 'coach' then 8 when 'team_leader' then 9
            when 'partner' then 10 else 1 end)
          from pipeline_events e where e.pipeline_id = p.id) as furthest_step,
         link_code
  from public.pipeline_people p;

-- anonymising also drops the free-text answer (the rest of answers are tick boxes)
create or replace function public.pipeline_tidy(dry boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n_dormant int; n_anon int; n_inbox int;
begin
  select count(*) into n_dormant from pipeline_people
    where status = 'active' and stage in ('applied','booked','attended')
      and stage_at < now() - interval '14 days';
  select count(*) into n_anon from pipeline_people
    where status = 'dormant' and updated_at < now() - interval '3 months';
  select count(*) into n_inbox from pipeline_inbox where at < now() - interval '30 days';
  if not dry then
    with d as (
      update pipeline_people set status = 'dormant'
      where status = 'active' and stage in ('applied','booked','attended')
        and stage_at < now() - interval '14 days'
      returning id, stage)
    insert into pipeline_events(pipeline_id, type, from_stage, source)
      select id, 'dormant', stage, 'system' from d;
    with a as (
      update pipeline_people set status = 'anonymised', anonymised_at = now(),
        name = null, phone = null, email = null, town = null, notes = null, answers = answers - 'why'
      where status = 'dormant' and updated_at < now() - interval '3 months'
      returning id)
    insert into pipeline_events(pipeline_id, type, source)
      select id, 'anonymised', 'system' from a;
    delete from pipeline_inbox where at < now() - interval '30 days';
  end if;
  return jsonb_build_object('dry', dry, 'to_dormant', n_dormant, 'to_anonymise', n_anon, 'inbox_cleared', n_inbox);
end $$;

alter table public.pipeline_links  enable row level security;
alter table public.pipeline_clicks enable row level security;
revoke all on public.pipeline_links, public.pipeline_clicks, public.pipeline_link_stats, public.pipeline_stats from anon, authenticated;
revoke execute on function public.pipeline_tidy(boolean) from public, anon, authenticated;
grant all on public.pipeline_links, public.pipeline_clicks, public.pipeline_link_stats, public.pipeline_stats to service_role;
grant execute on function public.pipeline_tidy(boolean) to service_role;
