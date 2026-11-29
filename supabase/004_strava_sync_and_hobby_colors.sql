-- Michele app: Strava sync timestamp + hobby colors on the new palette. (Applied directly via the Supabase connector.)
alter table strava_tokens add column if not exists last_sync_at timestamptz;
update hobbies set color = '#2E9BE6' where name = 'Meditation' and color = '#4192C1';
update hobbies set color = '#E8402A' where name = 'Socializing' and color = '#D94A33';
update hobbies set color = '#0E8A45' where name = 'Body Work' and color = '#1E7D46';
update hobbies set color = '#FF7A1A' where name = 'Cooking / Baking' and color = '#F28A2E';
