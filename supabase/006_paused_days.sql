-- Single days marked "not tracking" (on top of the date-range pause in settings).
create table if not exists paused_days (day date primary key, created_at timestamptz not null default now());
alter table paused_days enable row level security;
