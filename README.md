# Study Observatory

**A calm study tracker that knows the difference between time spent and time focused.**

**[Open the app](https://harsh54pro.github.io/Daily_tracker_app/)** · **[User guide](https://github.com/Harsh54pro/Daily_tracker_app/wiki)** · Works on phone and computer · Free, no ads

![Today: what you've focused on, today's plan and what to study next](docs/screenshots/today.png)

## Why I built it

An hour at the desk is rarely an hour of study: the phone lights up, a tab opens, a "quick break" grows. I wanted a tracker that is honest about that, showing how much time was really focused, what pulled me away, and where the hours go across everything I'm learning. So I built one for my own preparation.

---

## A timer that notices when you drift

<table>
<tr>
<td width="50%"><img src="docs/screenshots/timer-focusing.png" alt="Timer while focusing, in green"></td>
<td width="50%"><img src="docs/screenshots/timer-distracted.png" alt="Timer during a distraction, in amber, asking what pulled you away"></td>
</tr>
<tr>
<td align="center"><b>Focusing.</b> The clock counts only focused time.</td>
<td align="center"><b>Distracted.</b> One tap, the countdown freezes, and you can note why.</td>
</tr>
</table>

Most timers only know "running" and "paused". This one knows **focus**, **distraction** and **planned break**. When your attention slips, tap *Pause focus*: the clock stops, the screen turns amber, and you can tap what pulled you away. Tap *Resume* and you're back.

Every session becomes a timeline with a **focus productivity** score: the share of it you were actually focused. Planned Pomodoro breaks are kept separate, so resting on schedule never counts against you. Sessions below 75% ask for a short reason, and Today shows which reasons come up most.

![A finished session: its timeline of focus, distraction and breaks, and its productivity score](docs/screenshots/session-detail.png)

Refresh the page, close the laptop or lose your connection: the timer picks up exactly where it was. In Chrome or Edge on a computer it can pop out into a small always-on-top window, and `Space` pauses or resumes it.

---

## A library that mirrors how you learn

![The Library: fields, subjects and topics, each with the hours spent inside it](docs/screenshots/library.png)

Everything you study lives in one tree: **field › subject › topic**, for example *Artificial Intelligence › Machine Learning › Polynomial Regression*. Time on a topic also counts toward its subject and field, so you see at a glance where your effort goes.

A few rules keep the numbers honest:

- **You always time something specific.** You start a session on a topic or a project, never on "Machine Learning" as a whole.
- **Projects can span several areas.** A *Loan Default Prediction* project can belong to Machine Learning, Statistics and Finance at once, and its hours count fully in each.
- **No accidental duplicates.** If you create "Polynomial regression" when it already exists under another subject, the app asks whether you meant that one, and it can merge copies that slipped through.
- **Aims and tags** record *why* you studied (an exam, an interview) and *how* (revision, practice problems).

Already have a history of sessions? *Build from my history* turns it into a ready-made library in one step.

---

## Plans, goals and an honest look back

![Goals: progress toward each goal and the daily pace needed to finish on time](docs/screenshots/goals.png)

- **Today** shows hours focused, your productivity, your week and your streak, plus *Quick start* buttons that suggest what to pick up next.
- **Day plans** set how long you mean to spend on each subject, and track it as you go.
- **Goals** such as *120 hours for CFA Level 1 by February* show the daily pace you need, and warn you when you fall behind.
- **Weekly review** gives you a quiet place each week to write down what worked and what to change.

![Analytics: daily focused and total hours with a 7-day average](docs/screenshots/analytics.png)

**Analytics** turns it all into trends: focused versus total hours each day, a 7-day moving average, and breakdowns by subject. Averages count every calendar day, including the days you didn't study, so the numbers never flatter you.

---

## On your phone, offline, and in sync

<p align="center">
<img src="docs/screenshots/mobile-today.png" width="30%" alt="Today on a phone">
&nbsp;
<img src="docs/screenshots/mobile-focus.png" width="30%" alt="The focus timer on a phone">
&nbsp;
<img src="docs/screenshots/mobile-library-dark.png" width="30%" alt="The Library on a phone, in dark mode">
</p>

- **Install it** on your phone or computer like a normal app. It works with no connection at all.
- **Sync between devices** by signing in with your email. Finish a session on your laptop and it shows up on your phone a few seconds later.
- **Your data stays yours.** It's saved on your device first; sync is optional and private to your account. No ads, no tracking, and you can export or back up everything.
- **Light and dark themes**, keyboard shortcuts, and calm animations that switch off if your device asks for reduced motion.

---

## Under the hood

Built with **React 19**, **strict TypeScript** and **Vite**, with **Supabase** for sign-in and sync. Engineering highlights:

- **Event-based timer.** A session is a list of timestamped state changes, not a ticking counter, so it survives refreshes, sleep and closed tabs, and every past session can be replayed exactly.
- **Offline-first sync.** Changes are saved locally, then synced record by record. The newer edit wins, deletions are remembered on every device, and row-level security limits each account to its own rows.
- **Knowledge graph.** Hours roll up through a tree with multi-parent projects, cycle checks, name-variant detection and safe merges.
- **Tested and deployed automatically.** On every push, GitHub Actions type-checks the code, runs over 100 unit tests and publishes the site to GitHub Pages. A separate browser test walks through the main flows end to end.

Want to run it yourself? See **[For Developers](https://github.com/Harsh54pro/Daily_tracker_app/wiki/For-Developers)** in the wiki, or start with:

```sh
npm install
npm run dev
```

The screenshots above use made-up demo data. `node scripts/readme-screenshots.mjs` regenerates them.
