# Workbook and beta data dictionary

## Workbook inspection

All populated cells of all four sheets were inspected with typed openpyxl readers in formula and cached-value modes. `Daily_track` has Excel's full-sheet styled bounds (1,048,576 × 16,384); inspecting populated cells avoids treating this as a huge record table. Formula cached values are present for the formulas inspected. The source is never rewritten.

| Sheet | Role | Mapping |
|---|---|---|
| Daily_track | Study history. Header row 2; data starts at row 3. 13,906 populated cells, 1,870 formulas. | Historical study sessions. Row ID is deterministic. |
| General_knowledge | Secondary history. Header row 1; data starts at row 2. 361 populated cells, 3 formulas. | Secondary activities; minutes converted to seconds. |
| Analysis | 1 pivot table, 1 chart, 8 formulas, 861 populated cells. | Reference analytics only; never imported as study rows. |
| GPT cache | Empty. | No import. |

| Original Daily_track column | Stored / derived field |
|---|---|
| Date | Original value in `raw`; ISO calendar date, interpreted Asia/Kolkata. |
| Start Time / End Time | Datetime and time-only values combined with row date; UTC-offset ISO timestamps. End before start rolls to the next day. |
| Duration | Cached Excel duration converted to integer seconds as `gross`; checked against timestamps within 2 seconds. |
| Subject | Trimmed `subject`; untrimmed original in `raw`. |
| Aim | Trimmed `aim`; no guessed project mapping. |
| Method | Preserved label. Kickstart and pomodoro are historical labels, not inferred interval configurations. |
| Productivity | Cached ratio in [0,1]. Focus estimate = round(gross × ratio). Unknown stays null. |
| Distractions | Preserved original text. No fabricated event episodes. |
| Notes | Preserved notes and original string. |

General_knowledge preserves date, media/type, topics, aim, and time. Media/type maps to secondary category, topics to notes, aim to aim. Original headers and values remain in `raw`. Formula text is retained separately for imported study rows. Original workbook contains all unmodified source cells.

## Reconciled migration

`scripts/inspect_workbook.py` writes the import preview to `private/workbook.json`. Reconciliation results for the actual workbook (record counts, hour totals, date coverage, quarantined rows, duplicate flags, pivot-versus-rows differences) are kept in `private/MIGRATION_REPORT.md`, which is git-ignored because it summarises personal study history.

Rules applied:

- Rows with missing or implausible dates are quarantined, not imported, and kept in the private report.
- Unfinished or invalid rows are excluded and kept in the report.
- Possible duplicates are imported and flagged, never silently dropped.
- Cached duration is checked against start/end timestamps (tolerance 2 seconds).
- The Analysis pivot is reference only. Its cached totals can be stale and are never used as import authority. The workbook's monthly mean divides by active dates and its yearly mean by elapsed calendar days; this app uses calendar-day averages including zero days.

## Beta model

- Session: UUID for new rows; deterministic `excel-sheet-row` for imports. Subject, project, aim, method, tags, notes, source, optional manual/historical duration estimates. Optional secondary marker. New sessions also carry `nodeId` (the topic or project worked on; fields and subjects are areas and cannot hold a new session), `aimId`, `tagIds`, `intention` and `nextStep`; `subject`/`project`/`aim`/`tags` are still written as a text snapshot at the time, so analytics and CSV never depend on later renames. Older sessions have no ids and are matched to Library items by name when read; they are never rewritten.
- Library node (`store.nodes`, sync kind `node`): `id`, `name`, `kind` (`field`, `subject`, `topic`, `project`, `aim`, `tag`), optional `parentId` (tree kinds only; max depth 6, no cycles; a topic always has one), optional `alsoIn` (projects only: further areas the project belongs to; its hours count fully in each area and every ancestor once), `status` (`active`/`archived`), optional `mergedInto` (pointer left by a merge), `createdAt`, `updatedAt`. Deleting is allowed only for unused nodes and writes a tombstone.
- Timer event: absolute epoch milliseconds, destination state, transition type, optional distraction reason. Append-only state transitions; reason metadata can be updated on the current distraction.
- Segments: reproducibly derived from consecutive events; never separately persisted as a competing source.
- Goal: UUID, name, target hours, inclusive dates, optional subject, primary/secondary, creation timestamp.
- Preferences: default daily/weekly hours, theme, subject/project/aim lists.
- Active session: one locally persisted session, protected by a browser Web Lock across tabs.

Durations in displayed aggregates are seconds; timestamp milliseconds preserve transition precision. Focus productivity is sum(focus) / sum(focus + distraction); scheduled breaks excluded. Known coverage is duration with known productivity / gross duration. Modern sessions split at local midnight. Historical estimates remain explicitly aggregate estimates.

Production normalization and cloud ownership/RLS are future work, not a fake connected backend.
