Source: https://github.com/Harsh54pro/Daily_tracker_app · Stack: React 19, strict TypeScript, Vite, Vitest, Playwright, Supabase (optional cloud sync), GitHub Pages.

## Run it locally

Requires Node.js 22+ and npm.

```powershell
npm ci                 # install exact dependency versions
npm run dev            # http://127.0.0.1:5173
npm test               # unit tests
npm run typecheck      # strict TypeScript check
npm run build          # production build into dist/
npm run test:e2e       # Playwright browser check (dev server running, Chrome installed)
```

To open the dev server from a phone on the same Wi-Fi: `npx vite --host 0.0.0.0`, then visit `http://<computer's IP>:5173`.

Without Supabase settings the app runs local-only; the Cloud sync panel is hidden.

## Project layout

| Path | Contents |
|---|---|
| `src/lib/engine.ts` | Timer state machine, timestamps → focus/distraction/break totals, calendar helpers |
| `src/lib/insights.ts` | Low-productivity rules, patterns, improvement messages |
| `src/lib/planning.ts` | Day plans, goal progress, deadlines, weekly summary |
| `src/lib/backup.ts` | Backup format and merge (newer edit wins, tombstones) |
| `src/lib/sync.ts` | Cloud sync model: records ↔ rows, pending changes, applying pulled rows (pure, unit-tested) |
| `src/lib/cloud.ts` | Supabase client, email-link sign-in, pull and push |
| `src/lib/db.ts` | IndexedDB storage and the `Store` shape |
| `src/app/useObservatory.ts` | All app state and side effects (recording lock, recovery, backups, sync, shortcuts, mini timer) |
| `src/components/`, `src/features/<page>/` | UI |
| `supabase/migrations/` | Database table, Row Level Security policies, trigger |
| `tests/` | Unit tests on synthetic data only |
| `scripts/` | Workbook inspection (Python) and the Playwright browser check |
| `.github/workflows/deploy.yml` | CI: install, typecheck, test, build, deploy to Pages |
| `docs/wiki/` | Source of these wiki pages |

Design notes and remaining phases are in `IMPLEMENTATION_PLAN.md`; the workbook column mapping is in `DATA_DICTIONARY.md`.

## Deployment

Every push to `main` runs **Test and deploy**: `npm ci` → typecheck → tests → build with `BASE_PATH=/<repo>/` → publish to GitHub Pages. If any step fails, the previous version stays live. Pages must be set to **Settings → Pages → Source: GitHub Actions**.

The build reads two **repository variables** (Settings → Secrets and variables → Actions → *Variables*, not secrets, because both values are public by design):

| Variable | Value |
|---|---|
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | the project's **publishable** key (`sb_publishable_…`) |

For local development put the same values in `.env.local` (git-ignored) as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; see `.env.example`.

**Never** put the Supabase *secret* / service-role key or the database password anywhere in this repository or the app.

## How sync works

- Table `observatory_records`: one row per record (kinds: session, plan, goal, reason, preferences, tombstone, node), keyed by `(user_id, kind, id)`, with the record as JSON, the client edit time `updated_at`, and server time `synced_at`.
- Row Level Security: each signed-in user can read and write only their own rows; the `anon` role has no access.
- A trigger ignores an update whose `updated_at` is older than the stored one, so a stale offline device can't overwrite a newer edit.
- The client pulls rows changed since its last pull (with a short overlap), merges them with the backup rules, then pushes rows edited since they were last seen. A tombstone row records each deletion and removes the record's own row.
- Sign-in: Supabase email magic link, implicit flow (the link signs in whichever browser opens it). The default Supabase email carries only a link; a 6-digit code would need custom SMTP and an edited template.

## Set up your own copy

1. **Fork** the repository (or copy it) on GitHub.
2. **Pages:** Settings → Pages → Source: **GitHub Actions**. Push to `main` once; the app is now live local-only at `https://<you>.github.io/<repo>/`.
3. **Supabase (optional, free):** create a project, then
   - SQL Editor → run each file in `supabase/migrations/` in name order (`20261214000000_observatory_records.sql`, then `20261215000000_graph_nodes.sql`);
   - Authentication → URL Configuration → Site URL `https://<you>.github.io/<repo>/`, Redirect URLs `https://<you>.github.io/<repo>/**` and `http://127.0.0.1:5173/**`;
   - Settings → API Keys → copy the **publishable** key.
4. Add repository variables `SUPABASE_URL` and `SUPABASE_ANON_KEY`, and push (or re-run the workflow).
5. Open the app, sign in once under **Settings → Cloud sync**, then in Supabase **Authentication → Sign In / Providers** turn off **Allow new users to sign up** so nobody else can create accounts.

Free-plan limits: about 2 sign-in emails per hour (custom SMTP lifts this), and projects pause after about a week without any activity.

## Import the Excel history

The workbook is private and never committed (`*.xlsx` and `private/` are git-ignored).

1. Put `study tracker.xlsx` in the project folder.
2. `python scripts/inspect_workbook.py` writes `private/workbook.json` and a private reconciliation report.
3. `npm run dev`, open http://127.0.0.1:5173, and use **Review history → Import valid records** on Today.
4. If that browser is signed in to cloud sync, the history uploads and appears on every other device.

The import preview is served only by the dev server (`/__local/workbook`) and is never part of the production build.

## Privacy rules for contributors

Do not commit the workbook, real study records, backups, `.env.local`, secret keys, or reconciliation totals. Tests use synthetic data only.
