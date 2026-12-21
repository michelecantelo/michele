-- Michele app: database schema + seed data.
-- Paste this whole file into Supabase > SQL Editor > New query, then click Run. Safe to run once.
-- (Fresh installs only. An existing database gets later changes from the numbered files.)

create extension if not exists pgcrypto;

-- ---------- Food ----------
create table food_entries (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  logged_at timestamptz not null default now(),
  raw_text text not null,
  items jsonb not null,            -- [{name, portion, nutrients:{...}}]
  totals jsonb not null,           -- summed nutrients for the entry
  assumptions jsonb not null default '[]',
  usual_id uuid,
  signature text,                  -- normalized item names, used to suggest usuals
  note text
);
create index food_entries_day on food_entries (day);
create index food_entries_signature on food_entries (signature);

create table usuals (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  items jsonb not null,
  totals jsonb not null,
  times_logged int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- Quick logs (caffeine, alcohol, THC, supplements, water) ----------
create table quick_log_options (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('caffeine','alcohol','thc','supplement','water')),
  label text not null,
  nutrients jsonb not null default '{}',
  caffeine_mg numeric not null default 0,
  std_drinks numeric not null default 0,
  thc_mg numeric not null default 0,
  water_oz numeric not null default 0,
  note text,
  sort int not null default 0,
  active boolean not null default true
);

create table quick_logs (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  logged_at timestamptz not null default now(),
  option_id uuid references quick_log_options(id) on delete set null,
  category text not null,
  label text not null,
  nutrients jsonb not null default '{}',
  caffeine_mg numeric not null default 0,
  std_drinks numeric not null default 0,
  thc_mg numeric not null default 0,
  water_oz numeric not null default 0
);
create index quick_logs_day on quick_logs (day);

-- ---------- Targets (versioned; each row applies from effective_from onward) ----------
create table targets (
  id uuid primary key default gen_random_uuid(),
  effective_from date not null unique,
  "values" jsonb not null,          -- {protein_g:{min,max}, sat_fat_g:{max}, ...}
  day_type_addons jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- ---------- Settings (single row) ----------
create table settings (
  id int primary key default 1 check (id = 1),
  show_calories boolean not null default true,
  pantry text not null default '',
  pause_from date,
  pause_to date,
  water_counts_drinks boolean not null default false,
  dismissed_usual_signatures text[] not null default '{}'
);

-- ---------- Activity + hobbies (used in phases 2 and 3) ----------
create table strava_tokens (
  id int primary key default 1 check (id = 1),
  access_token text not null,
  refresh_token text not null,
  expires_at bigint not null,
  athlete_id bigint,
  backfilled_since date
);

create table activities (
  strava_id bigint primary key,
  start_time timestamptz not null,
  day date not null,
  type text not null,
  name text not null default '',
  duration_s int not null default 0,
  distance_m numeric not null default 0,
  manual_type text,
  description text -- fetched for yoga only, to spot hot yoga
);
create index activities_day on activities (day);

create table hobbies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color text not null,
  slot int not null check (slot between 1 and 6),
  archived_at timestamptz
);

create table hobby_logs (
  hobby_id uuid not null references hobbies(id) on delete cascade,
  day date not null,
  primary key (hobby_id, day)
);

-- ---------- Lock everything down: no public access, server uses the service role ----------
alter table food_entries enable row level security;
alter table usuals enable row level security;
alter table quick_log_options enable row level security;
alter table quick_logs enable row level security;
alter table targets enable row level security;
alter table settings enable row level security;
alter table strava_tokens enable row level security;
alter table activities enable row level security;
alter table hobbies enable row level security;
alter table hobby_logs enable row level security;

-- The app's server uses the service role; make sure it can reach every table even if
-- automatic API grants are turned off for this project.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;

-- ---------- Seed data ----------
insert into settings (id) values (1);

insert into targets (effective_from, "values") values (
  '2026-11-29',
  '{"calories":{"min":1550,"max":1650},"protein_g":{"min":100,"max":115},"carbs_g":{"min":160,"max":185},"fat_g":{"min":45,"max":55},"sat_fat_g":{"max":12}}'
);

-- Estimates behind each button; editable later. Supplement labels marked "confirm" need checking against the bottle.
insert into quick_log_options (category, label, caffeine_mg, sort) values
  ('caffeine', 'Double espresso', 125, 1),
  ('caffeine', 'Black tea', 47, 2),
  ('caffeine', 'Green tea', 28, 3),
  ('caffeine', 'Herbal tea', 0, 4),
  ('caffeine', 'Cup of coffee', 95, 5),
  ('caffeine', 'Cold brew', 200, 6);

insert into quick_log_options (category, label, std_drinks, nutrients, sort) values
  ('alcohol', 'Cosmo', 1.3, '{"calories":150,"carbs_g":8,"sugar_g":7}', 1),
  ('alcohol', 'Glass of white wine', 1, '{"calories":120,"carbs_g":4,"sugar_g":1}', 2),
  ('alcohol', 'Glass of sake', 1.5, '{"calories":230,"carbs_g":8}', 3),
  ('alcohol', 'Glass of soju', 0.6, '{"calories":65,"carbs_g":1}', 4),
  ('alcohol', 'Old fashioned', 1.3, '{"calories":175,"carbs_g":4,"sugar_g":4}', 5),
  ('alcohol', 'Mixed drink', 1, '{"calories":150,"carbs_g":10,"sugar_g":9}', 6),
  ('alcohol', 'Hard seltzer', 1, '{"calories":100,"carbs_g":2,"sugar_g":1}', 7),
  ('alcohol', 'Cider', 1.2, '{"calories":200,"carbs_g":22,"sugar_g":20}', 8);

insert into quick_log_options (category, label, thc_mg, sort) values
  ('thc', 'Quarter gummy', 1.25, 1),
  ('thc', 'Half gummy', 2.5, 2),
  ('thc', 'Full gummy', 5, 3);

insert into quick_log_options (category, label, nutrients, note, sort) values
  ('supplement', 'Iron bisglycinate 25 mg', '{"iron_mg":25}', null, 1),
  ('supplement', 'MegaFood Women''s Whole Body gummies', '{}', 'confirm label values', 2),
  ('supplement', 'Vitamin D', '{"vit_d_iu":2000}', 'placeholder dose, confirm', 3),
  ('supplement', 'Niacinamide 500 mg', '{"niacin_mg":500}', null, 4),
  ('supplement', 'Creatine 5 g', '{}', null, 5),
  ('supplement', 'AG1 (1 scoop)', '{"calories":50,"protein_g":2,"carbs_g":6,"fiber_g":2,"sugar_g":0.5}', 'confirm micros from label', 6);

insert into quick_log_options (category, label, water_oz, sort) values
  ('water', 'Glass', 8, 1),
  ('water', 'Bottle', 16.9, 2);

insert into usuals (name, items, totals) values (
  'Protein shake',
  '[{"name":"Momentous 100% Plant Protein, Vanilla Spice, with water","portion":"1 scoop (30.5 g)","nutrients":{"calories":120,"protein_g":20,"carbs_g":5,"fat_g":2.5,"fiber_g":0.5,"sugar_g":2}}]',
  '{"calories":120,"protein_g":20,"carbs_g":5,"fat_g":2.5,"fiber_g":0.5,"sugar_g":2}'
);

insert into hobbies (name, color, slot) values
  ('Reading', '#1A4395', 1),
  ('Meditation', '#4192C1', 2),
  ('Learning', '#172356', 3),
  ('Socializing', '#D94A33', 4),
  ('Body Work', '#1E7D46', 5),
  ('Cooking / Baking', '#F28A2E', 6);
create table if not exists paused_days (day date primary key, created_at timestamptz not null default now());
alter table paused_days enable row level security;
