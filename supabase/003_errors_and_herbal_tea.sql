-- Michele app: error log (filled automatically by the app; shown in Settings > Diagnostics).
-- Paste into Supabase > SQL Editor > New query, then Run. Safe to run once.

create table error_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  source text not null,          -- 'server' or 'browser'
  where_ text,                   -- route or screen
  message text not null,
  detail text
);
create index error_log_at on error_log (at desc);

alter table error_log enable row level security;
grant all on error_log to service_role;

-- Herbal tea button (no caffeine), listed with the teas.
update quick_log_options set sort = sort + 1 where category = 'caffeine' and sort >= 4;
insert into quick_log_options (category, label, caffeine_mg, sort) values ('caffeine', 'Herbal tea', 0, 4);
