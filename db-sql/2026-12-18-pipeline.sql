-- Maystone pipeline: additive only. Touches no existing table or row.
-- Stages, in order:
-- applied, booked, attended, onboarded, trial, first_sale, pro, coach, team_leader, partner
-- Side states: dormant (no move for 14 days before onboarding), anonymised (3 months dormant)

create table if not exists public.pipeline_people (
  id            uuid primary key default gen_random_uuid(),
  person_id     uuid references public.people(id) on delete set null, -- set once they get a portal login
  name          text,
  phone         text,
  email         text,
  town          text,
  area          text,            -- county/region only: kept after anonymising
  stage         text not null default 'applied',
  stage_at      timestamptz not null default now(),
  status        text not null default 'active',  -- active | dormant | anonymised | left
  source        text,            -- utm_source or "referral" / "organic"
  campaign      text,            -- utm_campaign
  ad            text,            -- utm_content (which ad)
  referred_by   uuid references public.pipeline_people(id) on delete set null,
  coach_id      uuid references public.people(id) on delete set null,
  whatsapp_optin boolean not null default false,
  checkin_pref  text,            -- rep chooses: daily | weekly | none
  booking_at    timestamptz,     -- next webinar/onboarding slot
  first_sale_at timestamptz,
  last_nudged_at timestamptz,
  flag          text,            -- 'stuck' etc. Only flags, a founder decides
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  anonymised_at timestamptz,
  constraint pipeline_stage_ok check (stage in
    ('applied','booked','attended','onboarded','trial','first_sale','pro','coach','team_leader','partner')),
  constraint pipeline_status_ok check (status in ('active','dormant','anonymised','left'))
);

create index if not exists pipeline_people_stage_idx on public.pipeline_people(stage, status);
create index if not exists pipeline_people_phone_idx on public.pipeline_people(phone);
create index if not exists pipeline_people_email_idx on public.pipeline_people(lower(email));

create table if not exists public.pipeline_events (
  id          bigint generated always as identity primary key,
  pipeline_id uuid not null references public.pipeline_people(id) on delete cascade,
  type        text not null,     -- applied, booked, rescheduled, cancelled, no_show, attended, stage, nudge, note, payment, dormant, anonymised
  from_stage  text,
  to_stage    text,
  source      text,              -- apply_form | calcom | zoom | stripe | portal | system
  details     jsonb not null default '{}'::jsonb,  -- never holds name/phone/email
  at          timestamptz not null default now()
);
create index if not exists pipeline_events_pid_idx on public.pipeline_events(pipeline_id, at);
create index if not exists pipeline_events_at_idx on public.pipeline_events(at desc);

-- Raw webhook log, for debugging and replays. Cleared after 30 days.
create table if not exists public.pipeline_inbox (
  id        bigint generated always as identity primary key,
  provider  text not null,
  event     text,
  payload   jsonb not null,
  handled   boolean not null default false,
  error     text,
  at        timestamptz not null default now()
);

-- Keep updated_at fresh, log every stage move automatically
create or replace function public.pipeline_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.stage is distinct from old.stage then
    new.stage_at := now();
    if new.stage = 'first_sale' and new.first_sale_at is null then new.first_sale_at := now(); end if;
    insert into public.pipeline_events(pipeline_id, type, from_stage, to_stage, source)
      values (new.id, 'stage', old.stage, new.stage, coalesce(current_setting('pipeline.source', true), 'system'));
  end if;
  return new;
end $$;

drop trigger if exists pipeline_touch_trg on public.pipeline_people;
create trigger pipeline_touch_trg before update on public.pipeline_people
  for each row execute function public.pipeline_touch();

create or replace function public.pipeline_log_new() returns trigger
language plpgsql as $$
begin
  insert into public.pipeline_events(pipeline_id, type, to_stage, source, details)
    values (new.id, 'applied', new.stage, coalesce(current_setting('pipeline.source', true), 'apply_form'),
            jsonb_build_object('source', new.source, 'campaign', new.campaign, 'ad', new.ad));
  return new;
end $$;

drop trigger if exists pipeline_log_new_trg on public.pipeline_people;
create trigger pipeline_log_new_trg after insert on public.pipeline_people
  for each row execute function public.pipeline_log_new();

-- Nightly tidy:
-- 1. Not yet onboarded and no move for 14 days -> dormant
-- 2. Dormant for 3 months -> name, phone, email, town, notes wiped; stats kept
-- 3. Webhook inbox older than 30 days -> cleared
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
        name = null, phone = null, email = null, town = null, notes = null
      where status = 'dormant' and updated_at < now() - interval '3 months'
      returning id)
    insert into pipeline_events(pipeline_id, type, source)
      select id, 'anonymised', 'system' from a;
    delete from pipeline_inbox where at < now() - interval '30 days';
  end if;
  return jsonb_build_object('dry', dry, 'to_dormant', n_dormant, 'to_anonymise', n_anon, 'inbox_cleared', n_inbox);
end $$;

-- Hourly flags: only flags, nobody gets sanctioned. Limits match the prototype (days in stage).
create or replace function public.pipeline_flag() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update pipeline_people set flag = case
      when stage_at < now() - (case stage
        when 'applied' then interval '2 days' when 'booked' then interval '3 days'
        when 'attended' then interval '3 days' when 'onboarded' then interval '3 days'
        when 'trial' then interval '5 days' when 'first_sale' then interval '14 days'
        when 'pro' then interval '30 days' when 'coach' then interval '30 days'
        when 'team_leader' then interval '45 days' else interval '60 days' end)
      then 'stuck' else null end
  where status = 'active';
  get diagnostics n = row_count;
  return n;
end $$;

-- Research view: no names, phones or emails. Safe to chart forever.
create or replace view public.pipeline_stats with (security_invoker = true) as
  select id, stage, status, source, campaign, ad, area,
         created_at::date as applied_on, first_sale_at,
         extract(day from coalesce(first_sale_at, now()) - created_at)::int as days_to_first_sale_or_now,
         (select max(case e.to_stage
            when 'booked' then 2 when 'attended' then 3 when 'onboarded' then 4 when 'trial' then 5
            when 'first_sale' then 6 when 'pro' then 7 when 'coach' then 8 when 'team_leader' then 9
            when 'partner' then 10 else 1 end)
          from pipeline_events e where e.pipeline_id = p.id) as furthest_step
  from public.pipeline_people p;

-- Locked down like the rest of maystone-db: RLS on, only the service key can touch it
alter table public.pipeline_people enable row level security;
alter table public.pipeline_events enable row level security;
alter table public.pipeline_inbox  enable row level security;
revoke all on public.pipeline_people, public.pipeline_events, public.pipeline_inbox, public.pipeline_stats from anon, authenticated;
revoke execute on function public.pipeline_tidy(boolean), public.pipeline_flag() from public, anon, authenticated;
grant all on public.pipeline_people, public.pipeline_events, public.pipeline_inbox, public.pipeline_stats to service_role;
grant execute on function public.pipeline_tidy(boolean), public.pipeline_flag() to service_role;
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
