-- Webinar connection (20 Dec 2026). Additive only.
-- pipeline_settings: small key/value store the edge function + portal read with the service key. RLS on, no policies = nobody else.
create table if not exists public.pipeline_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);
alter table public.pipeline_settings enable row level security;
-- Shared key the webinar app sends with every signal (made here, never typed by a person)
insert into public.pipeline_settings(key, value) values ('webinar_key', encode(extensions.gen_random_bytes(18), 'hex'))
  on conflict (key) do nothing;
insert into public.pipeline_settings(key, value) values ('webinar_url', 'https://maystone.base44.app/webinar')
  on conflict (key) do nothing;
insert into public.pipeline_settings(key, value) values ('webinar_on', 'no')
  on conflict (key) do nothing;
select key, length(value) as len from public.pipeline_settings order by key;
