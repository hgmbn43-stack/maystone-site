-- 3 Dec 2026: copies of the team tree, Nuvora dialler setup and the notification queue (sheets stay the source for now).
create table if not exists public.team_map (name text primary key, sits_under text, person_id uuid references public.people(id) on delete set null, parent_id uuid references public.people(id) on delete set null, data jsonb, copied_at timestamptz default now());
create table if not exists public.dialers (name text primary key, email text, on_trial boolean, us_number text, data jsonb, copied_at timestamptz default now());
create table if not exists public.phone_numbers (number text primary key, state text, use text, data jsonb, copied_at timestamptz default now());
create table if not exists public.push_queue (id bigint generated always as identity primary key, sheet_row int, queued_at timestamptz, recipient text, title text, body text, url text, any_hour boolean, sent text, copied_at timestamptz default now());
alter table public.team_map enable row level security;
alter table public.dialers enable row level security;
alter table public.phone_numbers enable row level security;
alter table public.push_queue enable row level security;
revoke all on public.team_map, public.dialers, public.phone_numbers, public.push_queue from anon, authenticated;
grant all on public.team_map, public.dialers, public.phone_numbers, public.push_queue to service_role;
grant usage, select on all sequences in schema public to service_role;
select table_name, (select count(*) from information_schema.role_table_grants g where g.table_name = t.table_name and g.grantee in ('anon','authenticated')) as public_grants
from information_schema.tables t where table_schema = 'public' and table_name in ('team_map','dialers','phone_numbers','push_queue') order by 1;
