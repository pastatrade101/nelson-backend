-- Multilingual site: languages, translated copy, and the record of every paid
-- translation run. Paste into the Supabase SQL editor; one transaction, and
-- safe to run twice. Nothing existing is changed: English stays in the
-- source columns, and a page in another language reads its translation on top.
begin;

-- ── Languages ────────────────────────────────────────────────────────────────
-- Switched on and off in the CMS. Only English is on at first: a language is
-- switched on once its translation has been checked, so a visitor never meets
-- a half-translated site.
create table if not exists languages (
  code text primary key check (code ~ '^[a-z]{2}$'),
  name text not null,
  native_name text not null,
  locale text not null,
  enabled boolean not null default false,
  is_default boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists languages_single_default on languages (is_default) where is_default;

insert into languages (code, name, native_name, locale, enabled, is_default, sort_order) values
  ('en', 'English', 'English', 'en-GB', true, true, 0),
  ('sw', 'Swahili', 'Kiswahili', 'sw-TZ', false, false, 1),
  ('de', 'German', 'Deutsch', 'de-DE', false, false, 2),
  ('fr', 'French', 'Français', 'fr-FR', false, false, 3),
  ('es', 'Spanish', 'Español', 'es-ES', false, false, 4),
  ('it', 'Italian', 'Italiano', 'it-IT', false, false, 5)
on conflict (code) do nothing;

-- ── Translated copy ──────────────────────────────────────────────────────────
-- One row per record and language. `fields` maps a path inside the record
-- (a column, `highlights.2`, or a path into a JSON column such as
-- `guide.3.body`) to [hash of the English it was made from, translated text]
-- and, when a person wrote it, a third element 1. A translation is shown only
-- while its English is unchanged: edit the English and that one field falls
-- back to English and shows as outdated in the CMS until it is translated
-- again. Which columns carry language is decided in the backend registry.
create table if not exists content_translations (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid not null,
  language_code text not null references languages(code) on update cascade,
  fields jsonb not null default '{}'::jsonb,
  status text not null default 'published' check (status in ('draft', 'published')),
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (entity_type, entity_id, language_code)
);
create index if not exists content_translations_by_language on content_translations (language_code, entity_id);
create index if not exists content_translations_by_type on content_translations (entity_type, language_code);

-- ── Paid runs ────────────────────────────────────────────────────────────────
-- Every call that costs money is recorded with its tokens and dollars, so the
-- CMS can show what has been spent and refuse a run that would pass the budget.
create table if not exists translation_runs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('batch', 'single')),
  model text not null,
  status text not null check (status in ('submitted', 'ended', 'ingested', 'canceled', 'failed')),
  languages text[] not null default '{}',
  entity_types text[] not null default '{}',
  batch_id text,
  request_count integer not null default 0,
  succeeded integer not null default 0,
  failed integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  estimate_usd numeric(10, 4) not null default 0,
  cost_usd numeric(10, 4) not null default 0,
  error text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz
);
create index if not exists translation_runs_open on translation_runs (status) where status = 'submitted';

-- What each request of a batch carries, so its answer can be put back in place.
create table if not exists translation_run_requests (
  run_id uuid not null references translation_runs(id) on delete cascade,
  custom_id text not null,
  language_code text not null,
  units jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'saved', 'failed')),
  error text,
  primary key (run_id, custom_id)
);

-- The API uses the service role; nothing here is readable with the public key.
alter table languages enable row level security;
alter table content_translations enable row level security;
alter table translation_runs enable row level security;
alter table translation_run_requests enable row level security;

commit;
