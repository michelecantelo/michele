alter table activities add column if not exists description text;
alter table strava_tokens add column if not exists backfilled_since date;
