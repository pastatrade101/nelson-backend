-- Tanzania safari flights (Nelson's "Tanzania Safari Flights Page" brief,
-- 21 Nov 2026): the hub at /tanzania-safari-flights and one page per route
-- at /tanzania-safari-flights/{from}-to-{to}, both read from data so a new
-- schedule means editing rows, not pages.
--
--   airstrips          the Airstrips collection (code, area, destination,
--                      nearby lodges, drive time, map position)
--   flight_routes      the Flight Routes collection (from/to, operator,
--                      timings, departures, fares, page copy, SEO)
--   flight_hub         the hub page's own fields (one row)
--   flight_routes_public
--                      what the public site reads: published routes between
--                      published airstrips, with the "from" fare worked out
--                      and the net fares left out
--   tours.flight_route_ids
--                      "Flights in this itinerary" on each tour
--   website_settings   flight markup (15%), fare rounding (US$5) and the
--                      price label
--
-- Net fares are admin only. They are never in a public API response, page
-- source or sitemap: the public site reads flight_routes_public, which has no
-- net fare columns, and row level security is on for the new tables, so only
-- the API's service role can read them at all. The markup setting is private
-- too (with it, anyone could work the net fare back out of the public fare).
--
-- Seeded as DRAFTS, with only what the brief itself gives: the eight
-- airstrips and ten launch routes (names, the codes the brief names, the
-- schedule validity), and the hub's H1 and SEO fields. Flight times,
-- departures, fares, map positions and copy come from the Flightlink
-- schedule and fare sheet, entered in the CMS. Nothing shows on the site
-- until it is published there.
--
-- Idempotent: safe to run more than once (Supabase SQL editor).

-- ── Airstrips ─────────────────────────────────────────────────────────────

create table if not exists airstrips (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  -- The airstrip's part of each route address: arusha-to-serengeti-seronera.
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  -- The three-letter code on the schedule, e.g. KOT.
  code text check (code is null or code ~ '^[A-Z0-9]{3}$'),
  -- True only for real IATA airport codes (ARK, ZNZ, DAR, MWZ, WIL, NBO):
  -- those are marked up as an Airport with an iataCode, the rest as a Place.
  code_is_iata boolean not null default false,
  area_served text,
  destination_id uuid references destinations(id) on delete set null,
  lodge_ids uuid[] not null default '{}',
  -- Free text, e.g. "15–60 min".
  drive_time text,
  latitude numeric(9, 6) check (latitude between -90 and 90),
  longitude numeric(9, 6) check (longitude between -180 and 180),
  short_description text check (char_length(short_description) <= 300),
  image_url text,
  image_alt text,
  sort_order integer not null default 0,
  status publish_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  created_by uuid references admin_users(id) on delete set null,
  updated_by uuid references admin_users(id) on delete set null
);

create unique index if not exists idx_airstrips_code
  on airstrips(code) where code is not null and deleted_at is null;
create index if not exists idx_airstrips_status_sort on airstrips(status, sort_order);
create index if not exists idx_airstrips_destination_id on airstrips(destination_id);

drop trigger if exists set_airstrips_updated_at on airstrips;
create trigger set_airstrips_updated_at before update on airstrips
  for each row execute function set_updated_at();

-- ── Flight routes ─────────────────────────────────────────────────────────

create table if not exists flight_routes (
  id uuid primary key default gen_random_uuid(),
  -- {from airstrip slug}-to-{to airstrip slug}, built by the CMS.
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  from_airstrip_id uuid not null references airstrips(id) on delete restrict,
  to_airstrip_id uuid not null references airstrips(id) on delete restrict,
  operator text not null default 'Flightlink'
    check (operator in ('Flightlink', 'Coastal', 'Auric')),
  -- Shortest direct option, in minutes.
  flight_minutes integer check (flight_minutes > 0 and flight_minutes < 1440),
  -- Left empty until the schedule is entered; the CMS asks for it before
  -- a route can be published.
  routing text check (routing in ('direct', 'via')),
  via_airstrip_ids uuid[] not null default '{}',
  -- [{ "departs": "07:30", "arrives": "08:30", "days": [1,2,3,4,5,6,7],
  --    "aircraft": "Cessna Caravan", "via": ["<airstrip id>"] }, ...]
  -- 24-hour East Africa Time; days are ISO weekdays, 1 = Monday.
  departures jsonb not null default '[]'::jsonb check (jsonb_typeof(departures) = 'array'),
  -- Admin only (see the note at the top).
  net_fare_usd numeric(10, 2) check (net_fare_usd >= 0),
  child_net_fare_usd numeric(10, 2) check (child_net_fare_usd >= 0),
  -- Empty = the global flight_markup_percent setting.
  markup_percent numeric(5, 2) check (markup_percent >= 0 and markup_percent <= 300),
  valid_from date,
  valid_to date,
  intro text,
  -- [{ "question": "...", "answer": "..." }, ...]
  faqs jsonb not null default '[]'::jsonb check (jsonb_typeof(faqs) = 'array'),
  featured_tour_ids uuid[] not null default '{}',
  meta_title text,
  meta_description text,
  og_image_url text,
  noindex boolean not null default false,
  reviewed_at date,
  sort_order integer not null default 0,
  status publish_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  created_by uuid references admin_users(id) on delete set null,
  updated_by uuid references admin_users(id) on delete set null,
  constraint flight_routes_from_not_to check (from_airstrip_id <> to_airstrip_id),
  constraint flight_routes_valid_dates check (valid_to is null or valid_from is null or valid_to >= valid_from)
);

-- One page per pair of airstrips.
create unique index if not exists idx_flight_routes_pair
  on flight_routes(from_airstrip_id, to_airstrip_id) where deleted_at is null;
create index if not exists idx_flight_routes_status_sort on flight_routes(status, sort_order);
create index if not exists idx_flight_routes_to on flight_routes(to_airstrip_id);

drop trigger if exists set_flight_routes_updated_at on flight_routes;
create trigger set_flight_routes_updated_at before update on flight_routes
  for each row execute function set_updated_at();

-- ── The hub page (one row) ────────────────────────────────────────────────

create table if not exists flight_hub (
  id boolean primary key default true check (id),
  status publish_status not null default 'draft',
  h1 text,
  -- The 50-word answer under the H1.
  answer text,
  hero_image_url text,
  hero_image_alt text,
  meta_title text,
  meta_description text,
  og_image_url text,
  noindex boolean not null default false,
  -- Key facts strip: [{ "label": "...", "value": "..." }, ...]
  key_facts jsonb not null default '[]'::jsonb check (jsonb_typeof(key_facts) = 'array'),
  -- The editor blocks (fly in or drive, how a bush flight works, practical
  -- details, FAQ), in the same block format as destination guides.
  guide jsonb not null default '[]'::jsonb check (jsonb_typeof(guide) = 'array'),
  -- Fly-in safaris block.
  featured_tour_ids uuid[] not null default '{}',
  sources_note text,
  reviewed_at date,
  valid_from date,
  valid_to date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references admin_users(id) on delete set null,
  constraint flight_hub_valid_dates check (valid_to is null or valid_from is null or valid_to >= valid_from)
);

drop trigger if exists set_flight_hub_updated_at on flight_hub;
create trigger set_flight_hub_updated_at before update on flight_hub
  for each row execute function set_updated_at();

-- ── Tours: "Flights in this itinerary" ────────────────────────────────────

alter table tours add column if not exists flight_route_ids uuid[] not null default '{}';
create index if not exists idx_tours_flight_route_ids on tours using gin (flight_route_ids);

-- ── Settings ──────────────────────────────────────────────────────────────
-- Changing the markup reprices every route that has no markup of its own.

insert into website_settings (setting_key, setting_value, setting_group, setting_type, is_public, description)
values
  ('flight_markup_percent', '15'::jsonb, 'flights', 'number', false,
   'Markup added to every net flight fare, in percent. Private: never sent to the public site.'),
  ('flight_fare_round_usd', '5'::jsonb, 'flights', 'number', false,
   'Public "from" fares are rounded up to a multiple of this many US dollars.'),
  ('flight_price_label', to_jsonb('From US$ {fare} per person, one way. Included in your Emnel quote.'::text), 'flights', 'text', true,
   'The fare line on the flights pages; {fare} is replaced by the route''s from fare.')
on conflict (setting_key) do nothing;

-- ── What the public site reads ────────────────────────────────────────────
-- Published routes whose two airstrips are published, without the net fares
-- or markup. from_fare_usd = net × (1 + markup), rounded up to the nearest
-- US$5; empty when there is no net fare ("Fare on request").

create or replace view flight_routes_public with (security_invoker = true) as
with pricing as (
  select
    coalesce((select (setting_value #>> '{}')::numeric from website_settings
              where setting_key = 'flight_markup_percent' and deleted_at is null
                and setting_value #>> '{}' ~ '^[0-9]+(\.[0-9]+)?$'), 15) as markup_percent,
    coalesce((select (setting_value #>> '{}')::numeric from website_settings
              where setting_key = 'flight_fare_round_usd' and deleted_at is null
                and setting_value #>> '{}' ~ '^[0-9]*[1-9][0-9]*(\.[0-9]+)?$'), 5) as round_to
)
select
  r.id, r.slug, r.from_airstrip_id, r.to_airstrip_id, r.operator, r.flight_minutes,
  r.routing, r.via_airstrip_ids, r.departures, r.valid_from, r.valid_to, r.intro, r.faqs,
  r.featured_tour_ids, r.meta_title, r.meta_description, r.og_image_url, r.noindex,
  r.reviewed_at, r.sort_order, r.updated_at,
  case when r.net_fare_usd is null then null
       else ceil(r.net_fare_usd * (1 + coalesce(r.markup_percent, p.markup_percent) / 100) / p.round_to) * p.round_to
  end as from_fare_usd
from flight_routes r
cross join pricing p
join airstrips f on f.id = r.from_airstrip_id and f.status = 'published' and f.deleted_at is null
join airstrips t on t.id = r.to_airstrip_id and t.status = 'published' and t.deleted_at is null
where r.status = 'published' and r.deleted_at is null;

-- ── Access ────────────────────────────────────────────────────────────────
-- The API uses the service role, which is not affected. With row level
-- security on and no policies, nobody else can read these tables, and on
-- Supabase the anon and authenticated roles lose direct access too.

alter table airstrips enable row level security;
alter table flight_routes enable row level security;
alter table flight_hub enable row level security;

do $$
declare
  r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on airstrips, flight_routes, flight_hub, flight_routes_public from %I', r);
    end if;
  end loop;
end $$;

-- ── Permissions ───────────────────────────────────────────────────────────
-- flight_routes.* also covers the hub page. flight_routes.fares (seeing and
-- editing net fares and markups) is for super admins and admins only.

insert into permissions (permission_key, description)
select permission_key, replace(permission_key, '.', ' ')
from unnest(array[
  'airstrips.view', 'airstrips.create', 'airstrips.update', 'airstrips.delete', 'airstrips.publish',
  'flight_routes.view', 'flight_routes.create', 'flight_routes.update', 'flight_routes.delete',
  'flight_routes.publish', 'flight_routes.fares'
]) as permission_key
on conflict (permission_key) do update set description = excluded.description;

-- Roles with rows in role_permissions have their in-memory list REPLACED at
-- boot (services/permissions.service.ts), so every role that should reach
-- the new screens needs its grants here.
insert into role_permissions (role, permission_key)
select role, permission_key
from (values ('super_admin'::user_role), ('admin'::user_role)) as roles(role)
cross join (select permission_key from permissions
            where permission_key like 'airstrips.%' or permission_key like 'flight_routes.%') as granted
on conflict do nothing;

insert into role_permissions (role, permission_key)
select 'content_manager'::user_role, permission_key
from permissions
where (permission_key like 'airstrips.%' or permission_key like 'flight_routes.%')
  and permission_key <> 'flight_routes.fares'
on conflict do nothing;

insert into role_permissions (role, permission_key)
select role, permission_key
from (values ('editor'::user_role), ('viewer'::user_role)) as roles(role)
cross join (values ('airstrips.view'), ('flight_routes.view')) as granted(permission_key)
on conflict do nothing;

-- ── Drafts from the brief ─────────────────────────────────────────────────
-- The airstrips the ten launch routes use. Codes only where the brief names
-- them; the rest come from the Flightlink schedule.

insert into airstrips (name, slug, code, code_is_iata, area_served, destination_id, sort_order, status)
select a.name, a.slug, a.code, a.code_is_iata, a.area_served,
       (select id from destinations where slug = a.destination_slug and deleted_at is null limit 1),
       a.sort_order, 'draft'
from (values
  ('Arusha',         'arusha',              'ARK', true,  null,                                       'arusha-tanzania',                  1),
  ('Seronera',       'serengeti-seronera',  null,  false, null,                                       'serengeti-national-park-tanzania', 2),
  ('Kogatende',      'serengeti-kogatende', 'KOT', false, 'Northern Serengeti, Mara River crossings', 'serengeti-national-park-tanzania', 3),
  ('Lake Manyara',   'lake-manyara',        null,  false, null,                                       'lake-manyara',                     4),
  ('Zanzibar',       'zanzibar',            'ZNZ', true,  null,                                       'zanzibar',                         5),
  ('Dar es Salaam',  'dar-es-salaam',       'DAR', true,  null,                                       null,                               6),
  ('Nairobi Wilson', 'nairobi-wilson',      'WIL', true,  null,                                       'nairobi-kenya',                    7),
  ('Maasai Mara',    'maasai-mara',         null,  false, null,                                       'maasai-mara',                      8)
) as a(name, slug, code, code_is_iata, area_served, destination_slug, sort_order)
on conflict (slug) do nothing;

-- The ten launch routes, valid for the March 2027 – May 2028 schedule.
insert into flight_routes (slug, from_airstrip_id, to_airstrip_id, operator, valid_from, valid_to, sort_order, status)
select f.slug || '-to-' || t.slug, f.id, t.id, 'Flightlink', date '2027-03-01', date '2028-05-31', r.sort_order, 'draft'
from (values
  ('arusha',              'serengeti-seronera',   1),
  ('arusha',              'serengeti-kogatende',  2),
  ('arusha',              'lake-manyara',         3),
  ('arusha',              'zanzibar',             4),
  ('serengeti-seronera',  'zanzibar',             5),
  ('serengeti-kogatende', 'zanzibar',             6),
  ('nairobi-wilson',      'arusha',               7),
  ('maasai-mara',         'serengeti-seronera',   8),
  ('zanzibar',            'arusha',               9),
  ('dar-es-salaam',       'arusha',              10)
) as r(from_slug, to_slug, sort_order)
join airstrips f on f.slug = r.from_slug and f.deleted_at is null
join airstrips t on t.slug = r.to_slug and t.deleted_at is null
where not exists (
  select 1 from flight_routes x
  where x.from_airstrip_id = f.id and x.to_airstrip_id = t.id and x.deleted_at is null
)
on conflict (slug) do nothing;

-- The hub page, in the brief's own words.
insert into flight_hub (id, status, h1, meta_title, meta_description, sources_note, valid_from, valid_to)
values (
  true, 'draft',
  'Tanzania Safari Flights: Routes, Flight Times and Fares',
  'Tanzania Safari Flights: Routes, Times & Fares 2027–28',
  'Every Serengeti, Ngorongoro and Zanzibar flight route, with flight times, daily departures and fares. Flights included in every Emnel fly-in safari.',
  'Schedules: Flightlink, valid Mar 2027 – May 2028. Times and fares may change; we confirm both when we quote.',
  date '2027-03-01', date '2028-05-31'
)
on conflict (id) do nothing;

-- Check: 8 airstrips, 10 routes and the hub row, all drafts.
select 'airstrips' as collection, count(*) as rows, count(*) filter (where status = 'draft') as drafts
from airstrips where deleted_at is null
union all
select 'flight_routes', count(*), count(*) filter (where status = 'draft')
from flight_routes where deleted_at is null
union all
select 'flight_hub', count(*), count(*) filter (where status = 'draft') from flight_hub;
