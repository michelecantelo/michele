# Michele

Personal home-screen web app for logging food, drinks, supplements, water, workouts and hobbies.
Next.js on Vercel, Supabase Postgres, Claude API for food parsing.

## One-time setup

1. **Supabase**: create a project, open SQL Editor, paste all of `supabase/schema.sql`, click Run.
2. **Vercel**: import this repo, then add these Environment Variables (names in `.env.example`):
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (Supabase > Project Settings > API)
   - `ANTHROPIC_API_KEY` (console.anthropic.com)
   - `ANTHROPIC_MODEL` (optional, defaults to `claude-sonnet-5-5`)
   - `APP_PASSCODE` (what you type to unlock the app)
   - `APP_SECRET` (32+ random characters)
   Then redeploy.
3. **Backups**: in GitHub > this repo > Settings > Secrets and variables > Actions, add
   `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Every Sunday and Wednesday a full export is saved to the
   `backups` branch (each backup is its own commit, so history is kept). Run it any time from the
   Actions tab ("Backup" > Run workflow).
4. **iPhone**: open the Vercel URL in Safari, tap Share > Add to Home Screen.

## Build phases

- Today, food chat + usuals + pantry, quick logs, water, targets with history, pause mode, backups.
- Activity: Strava connect (Settings link on the Activity tab), 7-week calendar, retagging, workout fuel add-ons.
- Hobbies: 6-dot tracker with rename/recolor/swap.
- Trends: closeness, range charts, month heatmap, day/week/month/custom comparisons.
- Diagnostics + error log in Settings; Apple Health daily sync via /api/health.

All playful copy lives in `lib/copy.ts`.
