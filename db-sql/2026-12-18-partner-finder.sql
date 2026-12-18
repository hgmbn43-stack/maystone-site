-- Partner finder (18 Dec 2026): Harvey's partner tier list, moved from the Claude page into the portal.
-- Additive only. Touches no existing table or row.
-- One row per business. Same fields as the tier list page (collection `opps`).
-- Harvey's own fields (status, dead_reason, last_contact, tier_by_hand, and tier when tier_by_hand) are only changed
-- from the portal. The morning search writes through partner_opps_upsert(), which never touches them.

create table if not exists public.partner_opps (
  id            text primary key,                 -- short kebab-case slug, same id as on the tier list page
  name          text not null,
  what          text,
  niche         text,
  commission    text,
  ticket        text,
  country       text,
  role          text,                             -- Setter / Closer / Both
  tier          text not null default 'C',
  score         integer,
  pts           jsonb,                            -- {warm, money, proof, hiring, reach, pays, uk}
  reasons       jsonb,                            -- ["Lead warmth: ... (30)", ...]
  first_message text,                             -- "first" on the tier list page
  handle        text,                             -- "@instagram"
  email         text,
  contact_url   text,
  sources       jsonb,                            -- [{site, url, date}]
  status        text not null default 'New',      -- New (= To message), Sent (= Messaged), Replied, Call booked, Trial, Partner, Dead
  dead_reason   text,
  last_contact  date,
  tier_by_hand  boolean not null default false,
  found         date,
  extra         jsonb not null default '{}'::jsonb, -- signals, check, binReason, estMonth, scoreV (kept as they were)
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),        -- any change
  search_at     timestamptz,                               -- last time the morning search wrote to it
  harvey_at     timestamptz,                               -- last time Harvey changed it in the portal
  constraint partner_opps_tier_ok check (tier in ('S','A','B','C','Binned')),
  constraint partner_opps_status_ok check (status in ('New','Sent','Replied','Call booked','Trial','Partner','Dead'))
);
create index if not exists partner_opps_tier_idx on public.partner_opps(tier, score desc);
create index if not exists partner_opps_status_idx on public.partner_opps(status);

-- one row per morning search (was collection `runs`)
create table if not exists public.partner_runs (
  day   date primary key,
  data  jsonb not null default '{}'::jsonb,
  at    timestamptz not null default now()
);

create or replace function public.partner_opps_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists partner_opps_touch on public.partner_opps;
create trigger partner_opps_touch before update on public.partner_opps for each row execute function public.partner_opps_touch();

-- The morning search writes ONLY through this. rows = a JSON array of cards in the tier list format
-- ({id, name, what, niche, commission, ticket, country, role, tier, score, pts, reasons, first, handle, email, contactUrl,
--   sources, found, signals, check, binReason, estMonth, scoreV}). New id = new row (status New).
-- Existing id = search fields updated (a field missing from the card is left as it was);
-- status, dead_reason, last_contact, tier_by_hand are never touched; tier only when Harvey hasn't set it by hand.
create or replace function public.partner_opps_upsert(rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; n_new int := 0; n_upd int := 0; ex public.partner_opps;
begin
  if jsonb_typeof(rows) <> 'array' then raise exception 'rows must be a JSON array'; end if;
  for r in select * from jsonb_array_elements(rows) loop
    if coalesce(r->>'id','') = '' or coalesce(r->>'name','') = '' then continue; end if;
    select * into ex from public.partner_opps where id = r->>'id';
    if not found then
      insert into public.partner_opps (id, name, what, niche, commission, ticket, country, role, tier, score, pts, reasons,
        first_message, handle, email, contact_url, sources, status, found, extra, search_at)
      values (r->>'id', r->>'name', r->>'what', r->>'niche', r->>'commission', r->>'ticket', r->>'country', r->>'role',
        coalesce(nullif(r->>'tier',''),'C'), (r->>'score')::numeric::int, r->'pts', r->'reasons', r->>'first', r->>'handle', r->>'email',
        r->>'contactUrl', r->'sources', 'New', coalesce((r->>'found')::date, current_date),
        jsonb_strip_nulls(jsonb_build_object('signals', r->'signals', 'check', r->'check', 'binReason', r->'binReason', 'estMonth', r->'estMonth', 'scoreV', r->'scoreV')),
        now());
      n_new := n_new + 1;
    else
      update public.partner_opps set
        name          = coalesce(r->>'name', name),
        what          = case when r ? 'what' then r->>'what' else what end,
        niche         = case when r ? 'niche' then r->>'niche' else niche end,
        commission    = case when r ? 'commission' then r->>'commission' else commission end,
        ticket        = case when r ? 'ticket' then r->>'ticket' else ticket end,
        country       = case when r ? 'country' then r->>'country' else country end,
        role          = case when r ? 'role' then r->>'role' else role end,
        tier          = case when ex.tier_by_hand or not (r ? 'tier') then tier else r->>'tier' end,
        score         = case when r ? 'score' then (r->>'score')::numeric::int else score end,
        pts           = case when r ? 'pts' then r->'pts' else pts end,
        reasons       = case when r ? 'reasons' then r->'reasons' else reasons end,
        first_message = case when r ? 'first' then r->>'first' else first_message end,
        handle        = case when r ? 'handle' then r->>'handle' else handle end,
        email         = case when r ? 'email' then r->>'email' else email end,
        contact_url   = case when r ? 'contactUrl' then r->>'contactUrl' else contact_url end,
        sources       = case when r ? 'sources' then r->'sources' else sources end,
        extra         = extra || jsonb_strip_nulls(jsonb_build_object('signals', r->'signals', 'check', r->'check', 'binReason', r->'binReason', 'estMonth', r->'estMonth', 'scoreV', r->'scoreV')),
        search_at     = now()
      where id = ex.id;
      n_upd := n_upd + 1;
    end if;
  end loop;
  return jsonb_build_object('new', n_new, 'updated', n_upd);
end $$;

alter table public.partner_opps enable row level security;
alter table public.partner_runs enable row level security;
revoke all on public.partner_opps, public.partner_runs from anon, authenticated;
revoke execute on function public.partner_opps_upsert(jsonb) from public, anon, authenticated;
grant all on public.partner_opps, public.partner_runs to service_role;
grant execute on function public.partner_opps_upsert(jsonb) to service_role;
