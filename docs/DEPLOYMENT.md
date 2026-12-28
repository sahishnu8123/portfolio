# Deployment

Pick one host. GitHub Pages is already set up; Cloudflare Pages is the alternative.

## Supabase (optional; needed for sign-in and cloud data)
1. Create a project and run `0001_initial.sql` then `0002_tracker.sql` from `supabase/migrations/` in the SQL Editor.
2. Authentication: add your user, disable new sign-ups and anonymous sign-ins.
3. Keep the `private` schema out of the Data API's exposed schemas.
4. Note the project URL, publishable key and your user ID.

For automatic sync, then follow [SYNC.md](SYNC.md).

## GitHub Pages
1. Settings > Pages > Source: GitHub Actions.
2. Settings > Secrets and variables > Actions > Variables: `SUPABASE_URL`,
   `SUPABASE_PUBLISHABLE_KEY`, `PORTFOLIO_OWNER_ID`. Leave unset for local mode.
3. Push to `main`.

## Cloudflare Pages
1. Workers & Pages > Create > Pages > connect the repository.
2. Framework preset: none. Output directory: `public`.
3. Build command: `node scripts/build-config.mjs && node scripts/sync-github.mjs`
4. Add the same three variables, then deploy.
5. Disable the GitHub Pages workflow if you do not want two copies.

`public/_headers` applies on Cloudflare, not on GitHub Pages. The daily schedule
redeploys GitHub Pages only.

## Scheduled synchronization
Only GitHub public data is synced, daily, into the deployed `data/github.json`.
It is used when a visitor's live request fails. GitHub can disable schedules in
public repositories after 60 days without activity.

## Not complete
- No OAuth or token encryption; `oauth-start`, `oauth-callback`, `sync` are empty.
- TryHackMe, Hack The Box, PortSwigger and CTFtime are manual or badge only.
- `connect.html` saves to the browser; `binding.html` reads `accounts.json`;
  neither uses the `platform_connections` table.
- No editor for projects, skills or progress (use the Supabase Table Editor).

## Final checklist
- [ ] Replace bracketed text, project descriptions and photo
- [ ] `.env` and secret keys are not committed
- [ ] SQL ran without errors
- [ ] New sign-ups are disabled
- [ ] Sign in, save, publish; confirm in a private window
- [ ] Unpublished project is invisible in a private window
- [ ] A second test user cannot change your rows; then delete that user
- [ ] GitHub link works with your real username
- [ ] Actions deployment succeeds
- [ ] Check on a real phone
