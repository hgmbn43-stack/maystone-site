-- 24 Dec 2026: end-of-session code word -> "stayed to the end" -> automatic login (portal script picks these up)
alter table public.pipeline_people add column if not exists stayed_at timestamptz;   -- entered the session's code word
alter table public.pipeline_people add column if not exists stayed_session timestamptz;
alter table public.pipeline_people add column if not exists login_at timestamptz;    -- portal login made (auto or by hand)
insert into public.pipeline_settings(key, value) values ('webinar_codes', '{}') on conflict (key) do nothing;  -- {"<session ISO>": "WORD"} overrides
insert into public.pipeline_settings(key,value) values ('webinar_code','2027') on conflict (key) do update set value=excluded.value, updated_at=now();
