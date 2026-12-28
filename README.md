# SAHISHNU THEEBAN's PORTFOLIO

A personal  portfolio and learning progress dashboard.

**Tagline:** Learning to think like a defender.

## Live Website

https://sahishnu8123.github.io/portfolio/

## GitHub Repository

https://github.com/sahishnu8123/portfolio

## Technology Stack

- HTML5
- CSS3
- JavaScript ES Modules
- Supabase PostgreSQL
- Supabase Authentication
- Supabase Storage
- Supabase Edge Functions
- GitHub Pages
- GitHub Actions

## Features

### Public Portfolio

- Personal profile
- Profile photo
- Education and professional introduction
- Cybersecurity projects
- Skills and achievements
- Learning progress
- Social media links
- Public email contact
- Private mobile-number request feature

### Profile Management

- Edit personal information
- Upload and remove profile photo
- Manage GitHub and LinkedIn links
- Manage custom social links
- Configure public email
- Manage private mobile number

### Admin Dashboard

- Achievements management
- Platform connections
- Project management
- Skills management
- Resume upload
- Progress tracking
- Platform synchronization
- Contact settings
- Visitor contact requests

### Contact Privacy

The mobile number is stored separately from public profile information.

Visitors cannot retrieve the private mobile number through the public profile.

Visitors can submit a request using their name and email address.

The owner can view and manage requests through the Admin dashboard.

## Project Structure

```text
public/
  index.html
  setup.html
  admin.html
  account.html

  assets/
    icons/
    images/

  css/
    base.css
    forms.css
    portfolio.css

  js/
    core/
    components/
    services/
    features/

supabase/
  migrations/
  functions/

.github/
  workflows/# Sahishnu's portfolio

A modular cybersecurity portfolio builder with a learning progress dashboard.

**Status:** Batch 6 (tested locally, ready to deploy). See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Stack
- HTML, CSS, vanilla JavaScript (ES modules)
- Supabase: Postgres, Auth, Storage, Edge Functions
- Cloudflare Pages (or any static host)
- GitHub Actions for scheduled sync

The only frontend library is `supabase-js`, loaded from jsDelivr at a pinned version.

## Structure
```
.github/workflows/     scheduled sync (later)
docs/                  design notes
public/                everything the browser can see
  assets/              icons, images
  css/                 tokens, base, layout, per-feature styles
  js/core/             router, event bus, state, Supabase client
  js/services/         all database and storage calls
  js/components/       reusable UI pieces
  js/features/         auth, portfolio, builder, dashboard, integrations
  vendor/              pinned third-party code
scripts/               build-config script (later)
supabase/migrations/   tables and Row Level Security policies
supabase/functions/    oauth-start, oauth-callback, sync, _shared
```

## Architecture
```
Browser --publishable key + user session--> Supabase API (RLS) --> Postgres/Storage
Browser --user session--> Edge Functions --secrets--> External services
GitHub Actions --SYNC_SECRET--> sync function
```

### Frontend layers
Dependencies point one way: `features -> components, services -> core`.

- A feature exports `{ path, requiresAuth, mount(el, ctx) }`; `mount` returns a cleanup function.
- Each page has a small entry script that mounts one feature.
- Features never import each other.
- Only services call Supabase.
- To add a feature: create its folder and register it in the router.

### Configuration
A static site cannot read `.env`. `scripts/build-config.mjs` (later) writes
`public/js/config.js` from the two browser-safe variables.

### External accounts
1. The signed-in user asks `oauth-start` for an authorization URL.
2. The function stores a single-use, expiring `state` tied to that user
   (plus a PKCE verifier where the provider supports it).
3. `oauth-callback` checks the state and exchanges the code on the server.
4. Tokens are encrypted and stored where browser roles have no access.

Request the narrowest scopes. For platforms without an official API, use manual
entry or file import. Never collect another site's password.

### Scheduled sync
GitHub Actions sends a request with `SYNC_SECRET`; the `sync` function verifies it
and does the work. The Supabase secret key never leaves Supabase. Scheduled runs
can be delayed, so sync must be safe to repeat.

## Security rules
- The publishable key is visible in the browser by design. It is safe only with
  Row Level Security enabled on every exposed table and on Storage.
- Secret / `service_role` keys never go in `public/`, Git or the browser.
- Visitors may read only published content. Keep private notes in separate tables.
- Only the owner can write. Disable public sign-ups.
- Escape or use `textContent` for all stored or imported text.

## Roadmap
1. Public portfolio frontend (router and config script move to Batch 2)
2. Profile setup stored in the browser
3. Database schema, RLS, authentication (then builder, dashboard, integrations, hardening)
## Platform connections
| Platform | Current method |
|---|---|
| GitHub | Public REST API, refreshed every 5 minutes while the page is visible; no sign-in, ownership not verified |
| TryHackMe, Hack The Box, PortSwigger, CTFtime | Manual tracking |

Manual does not mean a platform has no API; none is implemented here. Check its
current official documentation and terms before automating it. Never scrape
private pages. OAuth needs the server-side flow above and is not built yet.

Add a platform in `public/js/services/integrations/registry.js`.
Test with `node --test tests/*.test.mjs` (uses a fake GitHub response).

## Progress tracker
Run `supabase/migrations/0001_initial.sql`, then `0002_tracker.sql`, once each.
Sign in at `account.html`, save and publish your profile, then manage
achievements, platforms, projects, skills and resume at `admin.html`.
Totals count published achievement entries. `connect.html` and `binding.html`
are older local and file-based pages; the dashboard replaces them.

## Run locally
`python3 -m http.server 8788 --directory public`, then open http://localhost:8788.

## Editing content
- Profile: open `/setup.html`. It is saved in this browser only, through
  `js/services/profile-service.js`. `index.html` holds the defaults visitors see.
- Projects, sample stats and skills: `public/js/services/portfolio-service.js`
- Photo: add `public/assets/images/portrait.jpg` and update the image `src` and `alt`.
  Remove location metadata from the photo first.

## Deployment
Cloudflare Pages: no build command, output directory `public`.
A later batch adds a config script and build step.

## GitHub Pages
Set Settings > Pages > Source to GitHub Actions, then push to `main`.
`.github/workflows/pages.yml` publishes `public/`. Account links shown to
visitors on `binding.html` come from `public/data/accounts.json`.

## Supabase setup
1. Create a project. Run `supabase/migrations/0001_initial.sql` once in the SQL Editor.
2. Authentication: add your user (with a strong password), then turn off new sign-ups
   and keep anonymous sign-ins off. Copy your user ID.
3. Do not add the `private` schema to the Data API's exposed schemas.
4. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `PORTFOLIO_OWNER_ID`:
   in GitHub under Settings > Secrets and variables > Actions > Variables,
   and locally in `.env`, then run `node --env-file=.env scripts/build-config.mjs`.
5. Sign in at `account.html`, save your profile, then tick Publish.

Edit projects, skills and progress records in the Table Editor. Set `user_id` to
your user ID and tick `is_published` for rows visitors should see.
