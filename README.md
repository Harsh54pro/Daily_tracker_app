# Study Observatory

A personal, local-first study and productivity tracker: an event-based focus timer, distraction and low-productivity tracking, plans, weekly reviews, goals and analytics. Built with React, strict TypeScript and Vite. Data is stored in the browser (IndexedDB); nothing is sent to a server.

## Run it

```powershell
npm run dev            # http://127.0.0.1:5173
npm test               # unit tests (timer, analytics, backups, planning)
npm run test:e2e       # browser check; start the dev server first, needs Chrome
npm run build          # type-check and build into dist/
npx vite preview       # serve the production build
```

To open it on a phone on the same Wi-Fi: `npm run dev -- --host 0.0.0.0`, then visit `http://<this PC's IP>:5173`.

The Excel history import only works from the dev server on the computer that has `study tracker.xlsx`: run `python scripts/inspect_workbook.py`, then use **Review history** on Today. The workbook and the generated `private/workbook.json` are never committed or bundled.

## Using it on phone and laptop

Until cloud sync is connected, each browser keeps its own copy. To move records:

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
