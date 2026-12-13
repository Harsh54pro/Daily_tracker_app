# Study Observatory · local beta

This beta prioritizes a usable local app. The full master prompt remains the production roadmap; this is not a claim of production completion.

## Architecture

React with strict TypeScript and Vite. Domain calculations are independent of React in `src/lib/engine.ts` (timer, totals, calendar) and `src/lib/insights.ts` (low-productivity rules).

Source layout:

- `src/lib/` — pure logic and storage: `engine.ts`, `insights.ts`, `db.ts` (IndexedDB + preference normalization), `exporters.ts` (CSV/JSON).
- `src/app/` — `useObservatory.ts` owns all state and side effects; `context.ts` exposes it to pages via `useApp()`.
- `src/components/` — shared UI (`ui.tsx`, `charts.tsx`, `SessionRows.tsx`).
- `src/features/<page>/` — one folder per page (today, focus, activities, history, analytics, goals, projects, settings) plus `dialogs/`.
- `src/App.tsx` — shell only: sidebar, top bar, mobile navigation, dialogs. Browser IndexedDB stores the workspace transactionally; a synchronous localStorage recovery snapshot records each mutation before React updates. Web Locks prevent two tabs from concurrently recording. Absolute event timestamps are authoritative for timers; counts do not depend on tick frequency.

The runtime blocks npm network downloads. Existing local React/Vite/Lucide/Vitest packages were copied into this project's dependency directory. To keep the beta working, native IndexedDB replaces Dexie, accessible native controls replace shadcn, scoped CSS replaces Tailwind, and responsive SVG charts replace ECharts. These can be exchanged without changing the engine or data model. No remote font is required; system fallbacks apply offline.

## Implemented beta

- Today dashboard, focus timer, secondary manual activities, history, analytics, dated goals, simulator, classification creation, settings.
- Open-ended and configurable Pomodoro focus/break cycles; immediate manual distractions; optional reasons; skip/extend scheduled breaks; notes; finish early; timestamp recovery.
- Daily and weekly targets; custom dated subject and secondary hour goals; remaining pace.
- Real-data charts, weighted productivity, calendar average and zero days, daily heat calendar, subject allocation, modern distraction reasons.
- Manual logs with interval overlap checks; per-record details/deletion/export; JSON and CSV export; backup merge.
- Workbook inspection and local-only preview/commit; deterministic IDs; original values and formulas; quarantine report.
- Persistent theme, responsive sidebar/mobile navigation, service-worker production shell.
- Low-productivity check (configurable in Settings; defaults: threshold 75%, warn at 5 sessions, 7-day window). A timer session that finishes below the threshold opens a reason dialog (chips + note; "Later" keeps it flagged). Manual logs below the threshold cannot be saved without a reason. Today shows a reminder for unexplained low sessions and an attention warning (significant at twice the count) once the count is reached in the window, with the most common reasons. History has a "below threshold only" filter; Analytics shows a reason breakdown. Imported workbook rows are never asked for a reason; their original "Distractions" text is shown instead.
- Editable display name (default Harsh Ranjan).
- Backups and device transfer: sidebar backup age, reminder after a configurable number of days, download or system-share a JSON backup, merge a backup from another device (`src/lib/backup.ts`: union by ID, newer edit wins, deletion tombstones honoured both ways, local active timer untouched, idempotent). Desktop Chrome/Edge automatic backup folder via the File System Access API. `navigator.storage.persist()` requested at start-up with status in Settings.
- Mini timer: Document Picture-in-Picture window (desktop Chrome/Edge) with Pause/Resume/Finish; its own interval keeps the clock ticking when the main tab is throttled.
- Keyboard shortcuts (Space, Shift+F, Esc), quick-start buttons from the most frequent recent setups, PNG and maskable app icons, bundled fonts (no network font request).
- Low-productivity patterns (time of day, subject, weekday, dominant reason) reported only with minimum samples and a clear gap over the overall rate; a factual improvement message comparing the current and previous windows.
- Planning: per-day subject plans with plan-vs-actual (each subject credited up to its plan), Weekly Review page (targets, day bars, best/lowest day, distraction reasons, plan vs actual, reflection note), dated goals filtered by subject and/or aim with days left and required daily pace, upcoming deadlines on Today.

## Cross-device policy until sync

Each browser holds a full copy. Backups are the transfer mechanism. Merge never imports another device's running timer. Deleting a record on one device removes it on the other at the next merge. Concurrent edits to the same session resolve to the more recent edit; nothing is silently duplicated.

## Recovery policy

Pomodoro focus freezes on distraction. On reopening, all overdue automatic boundaries are reconstructed at their scheduled timestamps; this can complete a session while the browser is suspended. This is accounting under the selected timer policy, not proof the user was studying. Last focus cycle completes without a final rest. A break extension becomes distraction. No guaranteed background alarms. Clock reversal blocks manual transitions. All display/day boundaries use Asia/Kolkata. No cross-device lock or synchronization is claimed.

## Next production phases

1. Connect Supabase authentication, normalize categories, and implement tested RLS before any cloud sync. Add server active-session uniqueness and conflict reconciliation.
2. Add durable idempotent outbox, retry handling, cross-device recovery, goal revisions, category merge/archive, record corrections with audit trail.
3. Add browser-side XLSX upload, more flexible previews/corrections, project deadlines and targets, custom method templates, secondary timers and activity metrics.
4. Add complete analytics filters, annual contribution heatmap, distributions, 14/30-day averages, statistical samples and uncertainty, nonuniform simulator schedules.
5. Add long-break rules, auto-start preferences, notifications, app icons for all platforms; verify production PWA and mobile OS restrictions.
6. GitHub Pages deployment and verified authentication redirects after account/repository setup. No public publication or paid infrastructure is performed for this local request.

## Local data boundaries

`private/workbook.json` is excluded by git and is exposed only by the loopback Vite development server. It is not under `public` and is not part of the production bundle. The original XLSX stays unchanged and ignored. JSON exports contain private data and should be kept private.
