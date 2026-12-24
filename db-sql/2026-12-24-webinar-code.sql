-- 24 Dec 2026: end-of-session code word -> "stayed to the end" -> automatic login (portal script picks these up)
alter table public.pipeline_people add column if not exists stayed_at timestamptz;   -- entered the session's code word
alter table public.pipeline_people add column if not exists stayed_session timestamptz;
alter table public.pipeline_people add column if not exists login_at timestamptz;    -- portal login made (auto or by hand)
insert into public.pipeline_settings(key, value) values ('webinar_codes', '{}') on conflict (key) do nothing;  -- {"<session ISO>": "WORD"} overrides
insert into public.pipeline_settings(key,value) values ('webinar_code','2027') on conflict (key) do update set value=excluded.value, updated_at=now();
-- the hourly "stuck" flag no longer wipes the first-week flags set by the portal (passed_week1 / missed_week1 / due_to_go)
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
  where status = 'active' and (flag is null or flag = 'stuck');
  get diagnostics n = row_count;
  return n;
end $$;
