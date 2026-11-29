-- Michele app: daily Apple Health numbers (sent each morning by an iPhone Shortcut).
-- Paste into Supabase > SQL Editor > New query, then Run. Safe to run once.

create table daily_health (
  day date primary key,
  active_kcal numeric,
  resting_kcal numeric,
  steps numeric,
  distance_mi numeric,
  sleep_min numeric,
  resting_hr numeric,
  hrv_ms numeric,
  updated_at timestamptz not null default now()
);

alter table daily_health enable row level security;
grant all on daily_health to service_role;
