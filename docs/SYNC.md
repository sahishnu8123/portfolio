# Automatic sync (GitHub every 6 h, CTFtime every 12 h)

## Deploy, in this order
1. Back up, then run `supabase/migrations/0003_sync.sql` once in the SQL Editor.
2. Make a long secret: `openssl rand -hex 32`.
3. `supabase login`, then `supabase link --project-ref YOUR-REF`.
4. Set secrets (`APP_URL` is your site's origin only, no path):
   `supabase secrets set SYNC_SECRET=... PORTFOLIO_OWNER_ID=... APP_URL=https://you.github.io GITHUB_TOKEN=...`
5. `supabase functions deploy sync --no-verify-jwt`
6. Push the site.
7. In the dashboard, add GitHub (your username) and CTFtime (team name and numeric team ID
   from the `ctftime.org/team/ID` address). Tick "Show publicly" and press Refresh.
8. Edit the two placeholders in `supabase/schedule.sql` and run it once.

## Test the schedule
Temporarily run sooner:
`select cron.alter_job(jobid, schedule => '*/5 * * * *') from cron.job where jobname = 'sync-github';`
After 5 to 10 minutes:
`select * from sync_history order by attempted_at desc limit 5;` (trigger should be `scheduled`)
`select status_code, content, error_msg from net._http_response order by created desc limit 5;`
Then restore: same `alter_job` with `'0 */6 * * *'`.

## Check real API responses first
`node scripts/check-sync.mjs github YOUR_NAME`
`node scripts/check-sync.mjs ctftime YOUR_TEAM_ID`
