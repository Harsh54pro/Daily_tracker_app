# Study Observatory

**[Open the app](https://harsh54pro.github.io/Daily_tracker_app/)** · **[User guide (wiki)](https://github.com/Harsh54pro/Daily_tracker_app/wiki)**

A personal, local-first study and productivity tracker: an event-based focus timer, distraction and low-productivity tracking, plans, weekly reviews, goals and analytics. Built with React, strict TypeScript and Vite. Data is stored in the browser (IndexedDB) and, if you sign in, synced between your devices through Supabase.

## Run it

```powershell
npm run dev            # http://127.0.0.1:5173
npm test               # unit tests (timer, analytics, backups, planning)
npm run test:e2e       # browser check; start the dev server first, needs Chrome
npm run build          # type-check and build into dist/
npx vite preview       # serve the production build
```

To open it on a phone on the same Wi-Fi: `npx vite --host 0.0.0.0`, then visit `http://<this PC's IP>:5173`.

The Excel history import only works from the dev server on the computer that has `study tracker.xlsx`: run `python scripts/inspect_workbook.py`, then use **Review history** on Today. The workbook and the generated `private/workbook.json` are never committed or bundled.

## Cloud sync

Sign in with your email under **Settings → Cloud sync** on each device. Sessions, goals, plans, weekly reviews, deletions and settings (except light/dark theme) then sync through Supabase: a few seconds after each change, every minute while open, and when the connection returns. The running timer stays on the device that started it. Records keep working offline and sync later.

Sign-in uses an emailed link; open it on the same device and browser that asked for it (on iPhone, the home-screen app and Safari keep separate sign-ins). Free Supabase email allows only a few sign-in emails per hour.

Setup (once): run `supabase/migrations/*.sql` in the Supabase SQL editor, add the app URL to Authentication → URL Configuration, then set the public project URL and anon key as repository **variables** `SUPABASE_URL` and `SUPABASE_ANON_KEY` (and in `.env.local` as `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` for local development). Row Level Security limits every account to its own rows. Never put the service-role key in the app.

## Moving data without an account

Without cloud sync each browser keeps its own copy. To move records:

1. On the device that has the new records, open **Settings → Backups** and choose **Send to another device** (phone share sheet) or **Download backup**.
2. On the other device, choose **Merge a backup from another device**.

Merging is safe to repeat: records are combined by ID, the more recently edited copy wins, deletions are remembered on both sides, and the running timer is never touched. On desktop Chrome or Edge you can also pick an **automatic backup folder** (for example a Google Drive or OneDrive folder) that is written a few seconds after every change.

## Mini timer

On desktop Chrome or Edge, **Pop out mini timer** (Focus page or the top bar) opens a small always-on-top window with Pause / Resume / Finish. Shortcuts: `Space` pause or resume, `Shift+F` finish, `Esc` close a dialog.

## Project layout

- `src/lib/` pure logic: `engine.ts` (timer and calendar), `insights.ts` (low-productivity rules and patterns), `planning.ts` (plans, goals, weekly review), `backup.ts` (merge), `db.ts` (IndexedDB).
- `src/app/` state (`useObservatory.ts`) and context.
- `src/components/`, `src/features/<page>/` UI.
- `tests/` unit tests with synthetic data only. `scripts/` workbook inspection and browser check.

See `IMPLEMENTATION_PLAN.md` for architecture and remaining phases and `DATA_DICTIONARY.md` for the workbook mapping.
