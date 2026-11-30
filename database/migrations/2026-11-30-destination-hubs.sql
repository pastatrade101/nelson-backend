-- Destination hubs (Nelson's "Destination Hubs & Mapping" brief, 21 Nov 2026).
--
-- Every destination belongs to one of four hubs (Tanzania, Kilimanjaro,
-- Zanzibar, Kenya) and sits in a Hub > Region > Place hierarchy, so the menu,
-- the /destinations directory, the hub and region pages and every breadcrumb
-- are built from these fields instead of by hand.
--
-- 1. New columns (all additive; the site ignores them until the new code is
--    deployed):
--      kind          hub | region | place | route | gateway      (brief: "Type")
--      hub           tanzania | kilimanjaro | zanzibar | kenya
--      parent_id     the Hub or Region record above it (breadcrumbs)
--      sort_order    order on hub pages, the directory and the menu
--      also_in_hubs  extra hubs it is cross-listed in
--    country, region and location already exist and are reused: country is
--    Tanzania or Kenya, region becomes a fixed list per hub (checked by the
--    API), and location is the brief's "Location detail".
-- 2. The 21 existing records are tagged exactly as the brief's mapping table.
--    Regions that mixed circuits, Kenyan counties and "East Africa" are
--    replaced by the fixed list; each Kenyan county moves into the record's
--    location text so it is still shown on the place page.
-- 3. The new records the brief lists are created as DRAFTS with names and
--    tags only (Kilimanjaro and Kenya hubs, six region pages, the six
--    Kilimanjaro routes, Mount Meru, Moshi, Stone Town). Each needs its short
--    description, card image and copy in the CMS before it can be published;
--    nothing about them is shown on the site while they are drafts.
-- 4. Trust lines and "Pair it with" hubs for the hubs, in the brief's own
--    words, go into destinations.page (requires 2026-11-24-destination-page).
--
-- Does NOT change any slug. The two moves the brief asks for
-- (tanzania-safari -> tanzania, arusha -> arusha-national-park) are made in
-- the CMS so links picked in the editors follow them; the site 301s the old
-- addresses. This file finds those two records by either slug, so it can run
-- before or after the move, and more than once.

-- ── 1. Columns ─────────────────────────────────────────────────────────────

alter table destinations add column if not exists kind text;
alter table destinations add column if not exists hub text;
alter table destinations add column if not exists parent_id uuid references destinations(id) on delete set null;
alter table destinations add column if not exists sort_order integer not null default 0;
alter table destinations add column if not exists also_in_hubs text[] not null default '{}';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'destinations_kind_check') then
    alter table destinations add constraint destinations_kind_check
      check (kind is null or kind in ('hub', 'region', 'place', 'route', 'gateway'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'destinations_hub_check') then
    alter table destinations add constraint destinations_hub_check
      check (hub is null or hub in ('tanzania', 'kilimanjaro', 'zanzibar', 'kenya'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'destinations_also_in_hubs_check') then
    alter table destinations add constraint destinations_also_in_hubs_check
      check (also_in_hubs <@ array['tanzania', 'kilimanjaro', 'zanzibar', 'kenya']::text[]);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'destinations_parent_not_self') then
    alter table destinations add constraint destinations_parent_not_self
      check (parent_id is null or parent_id <> id);
  end if;
end $$;

create index if not exists idx_destinations_hub on destinations(hub);
create index if not exists idx_destinations_parent_id on destinations(parent_id);

-- ── 2 + 3. Records ─────────────────────────────────────────────────────────
-- One row per record in the brief. `slugs` lists every slug the record may
-- have (old first), `create_as` is the slug a missing record is created with.

drop table if exists hub_map;
create temporary table hub_map (
  slugs text[], create_as text, name text, kind text, hub text, country text,
  region text, parent_slugs text[], sort_order int
);

insert into hub_map values
  -- Hubs
  (array['tanzania-safari', 'tanzania'], null,          'Tanzania',     'hub', 'tanzania',    'Tanzania', null, null, 1),
  (array['kilimanjaro'],                 'kilimanjaro', 'Kilimanjaro',  'hub', 'kilimanjaro', 'Tanzania', null, null, 2),
  (array['zanzibar'],                    null,          'Zanzibar',     'hub', 'zanzibar',    'Tanzania', null, null, 3),
  (array['kenya'],                       'kenya',       'Kenya',        'hub', 'kenya',       'Kenya',    null, null, 4),
  -- Region pages (their region is the one they cover)
  (array['northern-circuit'],       'northern-circuit',       'Northern Circuit',     'region', 'tanzania', 'Tanzania', 'Northern Circuit',     array['tanzania-safari', 'tanzania'], 1),
  (array['southern-circuit'],       'southern-circuit',       'Southern Circuit',     'region', 'tanzania', 'Tanzania', 'Southern Circuit',     array['tanzania-safari', 'tanzania'], 2),
  (array['western-tanzania'],       'western-tanzania',       'Western Tanzania',     'region', 'tanzania', 'Tanzania', 'Western Tanzania',     array['tanzania-safari', 'tanzania'], 3),
  (array['southern-kenya'],         'southern-kenya',         'Southern Kenya',       'region', 'kenya',    'Kenya',    'Southern Kenya',       array['kenya'], 1),
  (array['rift-valley-lakes'],      'rift-valley-lakes',      'Rift Valley Lakes',    'region', 'kenya',    'Kenya',    'Rift Valley Lakes',    array['kenya'], 2),
  (array['laikipia-and-the-north'], 'laikipia-and-the-north', 'Laikipia & the North', 'region', 'kenya',    'Kenya',    'Laikipia & the North', array['kenya'], 3),
  -- Tanzania
  (array['arusha-tanzania'],                  null, 'Arusha (town)',          'gateway', 'tanzania', 'Tanzania', 'Northern Circuit', array['northern-circuit'], 0),
  (array['arusha', 'arusha-national-park'],   null, 'Arusha National Park',   'place',   'tanzania', 'Tanzania', 'Northern Circuit', array['northern-circuit'], 1),
  (array['tarangire-national-park'],          null, 'Tarangire National Park','place',   'tanzania', 'Tanzania', 'Northern Circuit', array['northern-circuit'], 2),
  (array['lake-manyara'],                     null, 'Lake Manyara',           'place',   'tanzania', 'Tanzania', 'Northern Circuit', array['northern-circuit'], 3),
  (array['ngorongoro'],                       null, 'Ngorongoro Crater',      'place',   'tanzania', 'Tanzania', 'Northern Circuit', array['northern-circuit'], 4),
  (array['serengeti-national-park-tanzania'], null, 'Serengeti National Park','place',   'tanzania', 'Tanzania', 'Northern Circuit', array['northern-circuit'], 5),
  (array['lake-eyasi'],                       null, 'Lake Eyasi',             'place',   'tanzania', 'Tanzania', 'Northern Circuit', array['northern-circuit'], 6),
  (array['nyerere'],                          null, 'Nyerere National Park',  'place',   'tanzania', 'Tanzania', 'Southern Circuit', array['southern-circuit'], 1),
  (array['ruaha'],                            null, 'Ruaha',                  'place',   'tanzania', 'Tanzania', 'Southern Circuit', array['southern-circuit'], 2),
  (array['mikumi'],                           null, 'Mikumi',                 'place',   'tanzania', 'Tanzania', 'Southern Circuit', array['southern-circuit'], 3),
  (array['mafia-island'],                     null, 'Mafia Island',           'place',   'tanzania', 'Tanzania', 'Coast',            array['tanzania-safari', 'tanzania'], 1),
  -- Kilimanjaro (all new)
  (array['machame-route'],          'machame-route',          'Machame Route',          'route',   'kilimanjaro', 'Tanzania', 'Routes',        array['kilimanjaro'], 1),
  (array['lemosho-route'],          'lemosho-route',          'Lemosho Route',          'route',   'kilimanjaro', 'Tanzania', 'Routes',        array['kilimanjaro'], 2),
  (array['marangu-route'],          'marangu-route',          'Marangu Route',          'route',   'kilimanjaro', 'Tanzania', 'Routes',        array['kilimanjaro'], 3),
  (array['rongai-route'],           'rongai-route',           'Rongai Route',           'route',   'kilimanjaro', 'Tanzania', 'Routes',        array['kilimanjaro'], 4),
  (array['northern-circuit-route'], 'northern-circuit-route', 'Northern Circuit Route', 'route',   'kilimanjaro', 'Tanzania', 'Routes',        array['kilimanjaro'], 5),
  (array['umbwe-route'],            'umbwe-route',            'Umbwe Route',            'route',   'kilimanjaro', 'Tanzania', 'Routes',        array['kilimanjaro'], 6),
  (array['mount-meru'],             'mount-meru',             'Mount Meru',             'place',   'kilimanjaro', 'Tanzania', 'Warm-up climb', array['kilimanjaro'], 1),
  (array['moshi'],                  'moshi',                  'Moshi',                  'gateway', 'kilimanjaro', 'Tanzania', 'Gateway',       array['kilimanjaro'], 1),
  -- Zanzibar
  (array['stone-town'],   'stone-town', 'Stone Town',   'place', 'zanzibar', 'Tanzania', 'Unguja', array['zanzibar'], 1),
  (array['pemba-island'], null,         'Pemba Island', 'place', 'zanzibar', 'Tanzania', 'Pemba',  array['zanzibar'], 1),
  -- Kenya
  (array['nairobi-kenya'],             null, 'Nairobi',                 'gateway', 'kenya', 'Kenya', 'Gateway',              array['kenya'], 1),
  (array['maasai-mara'],               null, 'Maasai Mara',             'place',   'kenya', 'Kenya', 'Southern Kenya',       array['southern-kenya'], 1),
  (array['amboseli-national-park'],    null, 'Amboseli National Park',  'place',   'kenya', 'Kenya', 'Southern Kenya',       array['southern-kenya'], 2),
  (array['lake-nakuru-national-park'], null, 'Lake Nakuru National Park','place',  'kenya', 'Kenya', 'Rift Valley Lakes',    array['rift-valley-lakes'], 1),
  (array['lake-naivasha'],             null, 'Lake Naivasha',           'place',   'kenya', 'Kenya', 'Rift Valley Lakes',    array['rift-valley-lakes'], 2),
  (array['ol-pejeta-conservancy'],     null, 'Ol Pejeta Conservancy',   'place',   'kenya', 'Kenya', 'Laikipia & the North', array['laikipia-and-the-north'], 1),
  (array['samburu-national-reserve'],  null, 'Samburu National Reserve','place',   'kenya', 'Kenya', 'Laikipia & the North', array['laikipia-and-the-north'], 2);

-- Create the missing records as drafts (name and tags only).
insert into destinations (name, slug, country, kind, hub, region, sort_order, status)
select m.name, m.create_as, m.country, m.kind, m.hub, m.region, m.sort_order, 'draft'
from hub_map m
where m.create_as is not null
  and not exists (select 1 from destinations d where d.slug = any (m.slugs) and d.deleted_at is null)
-- A deleted record can still hold the slug; it is left alone and reported by
-- the check at the end rather than revived.
on conflict (slug) do nothing;

-- Kenyan counties move from region into the location text, so the place
-- page still shows "Narok County" once region holds "Southern Kenya".
update destinations d
set location = case
    when coalesce(trim(d.location), '') = '' then d.region
    else d.region || ', ' || d.location
  end
from hub_map m
where d.slug = any (m.slugs)
  and d.deleted_at is null
  and d.region ilike '% County'
  and coalesce(d.location, '') not ilike '%' || d.region || '%';

-- Tag every record (existing names are left as they are).
update destinations d
set kind = m.kind,
    hub = m.hub,
    country = m.country,
    region = m.region,
    sort_order = m.sort_order
from hub_map m
where d.slug = any (m.slugs)
  and d.deleted_at is null;

-- Parents (after every record exists).
update destinations d
set parent_id = p.id
from hub_map m
join destinations p on p.slug = any (m.parent_slugs) and p.deleted_at is null
where d.slug = any (m.slugs)
  and d.deleted_at is null
  and m.parent_slugs is not null;

drop table hub_map;

-- ── 4. Hub trust lines and pairings (the brief's own wording) ──────────────
-- Only filled where the page has none yet, so an edit made in the CMS wins.

update destinations
set page = coalesce(page, '{}'::jsonb) || jsonb_build_object('trust_line', 'Planned in Arusha by the team that guides you.')
where hub in ('tanzania', 'kilimanjaro', 'zanzibar') and kind = 'hub' and deleted_at is null
  and coalesce(page ->> 'trust_line', '') = '';

update destinations
set page = coalesce(page, '{}'::jsonb) || jsonb_build_object('trust_line', 'Planned by Emnel. Guided by our hand-picked Kenya team, staying in camps we know first-hand.')
where hub = 'kenya' and kind = 'hub' and deleted_at is null
  and coalesce(page ->> 'trust_line', '') = '';

-- "Pair it with": Tanzania -> Kilimanjaro and Zanzibar; Kenya -> Tanzania and
-- Zanzibar. Hub pairings are hub keys; a hub with none set pairs with all.
update destinations
set page = coalesce(page, '{}'::jsonb) || jsonb_build_object('pair_hubs', jsonb_build_array('kilimanjaro', 'zanzibar'))
where hub = 'tanzania' and kind = 'hub' and deleted_at is null and page -> 'pair_hubs' is null;

update destinations
set page = coalesce(page, '{}'::jsonb) || jsonb_build_object('pair_hubs', jsonb_build_array('tanzania', 'zanzibar'))
where hub = 'kenya' and kind = 'hub' and deleted_at is null and page -> 'pair_hubs' is null;

-- Checks (run after; each should return no rows):
-- Published destinations without a hub:
--   select slug, kind, hub, region from destinations
--   where deleted_at is null and status = 'published' and (kind is null or hub is null);
-- Records from the brief that are missing (e.g. a deleted record holds the slug):
--   select m.name from (values ('kilimanjaro'),('kenya'),('northern-circuit'),('southern-circuit'),
--     ('western-tanzania'),('southern-kenya'),('rift-valley-lakes'),('laikipia-and-the-north'),
--     ('machame-route'),('lemosho-route'),('marangu-route'),('rongai-route'),('northern-circuit-route'),
--     ('umbwe-route'),('mount-meru'),('moshi'),('stone-town')) m(name)
--   where not exists (select 1 from destinations d where d.slug = m.name and d.deleted_at is null);
