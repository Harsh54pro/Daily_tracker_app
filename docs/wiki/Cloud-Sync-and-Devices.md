Cloud sync keeps your phone, laptop and any other browser in step. It is optional: without it the app works fully on one device, and you can move records with backup files instead (see [Backups and Your Data](Backups-and-Your-Data)).

## What syncs

| Syncs between devices | Stays on each device |
|---|---|
| Sessions, including reasons and edits | The **running timer** (it stays on the device that started it) |
| Secondary activities | Light / dark theme |
| Goals | The automatic backup folder (desktop) |
| Daily plans and weekly review notes | |
| Deletions | |
| Settings: name, targets, subjects/projects/aims, low-productivity rules, backup reminder | |

## Signing in on a device

1. Open the app on that device, in the browser you will use it in.
2. **Settings → Cloud sync**, enter your email, press **Email me a sign-in link**.
3. Open the email and tap **Sign in**. The app opens and the sidebar shows **Cloud sync on · Synced just now**.

Anything already recorded on that device is added to your account, and everything in your account appears on the device within a few seconds.

**Good to know**

- **Each link works once.** Clicking it a second time shows "That sign-in link has expired or was already used"; request a new one.
- **The link signs in whichever browser opens it.** If it opens in the wrong browser (for example your email app opens Edge but you use the app in Chrome), copy the link and paste it into the address bar of the right browser instead.
- **Only a few sign-in emails per hour.** The free email service allows about 2 per hour for the whole project. If you see "Too many emails sent recently", wait an hour.
- **Check spam** if the email doesn't arrive within a minute.
- **iPhone:** the Home Screen app and Safari keep separate sign-ins. Sign in from inside the Home Screen app.

## Staying signed in

You sign in **once per browser**. The sign-in is renewed automatically in the background; you do not need a new link each time.

You will need a new link only if you:
- press **Sign out** in Settings,
- clear the browser's **cookies and site data** (this also clears the app's copy on that device; your records stay safe in your account and come back after signing in),
- use a private / incognito window,
- use a different browser, browser profile or device,
- on iPhone, leave Safari (not the Home Screen app) unopened for 7 days.

## When does it sync?

- right after you sign in,
- about 3 seconds after any change,
- every minute while the app is open and visible,
- when the internet comes back, and when you switch back to the app.

The sidebar always shows the state: *Synced just now*, *Syncing…*, *Offline · will sync when back online*, or *Sync failed · will retry*. **Settings → Cloud sync → Sync now** forces a sync.

## Offline and conflicts

- **Offline is fine.** Keep recording; changes upload when you are back online.
- **The newer edit wins.** If the same session was edited on two devices, the more recent edit is kept, even if the device with the older edit syncs later.
- **Deletions are remembered.** A session deleted on one device is removed everywhere and never comes back from an old device or an old backup.
- **Nothing is duplicated.** Records are matched by their ID.

## Privacy and security

- Your records are stored in a private Supabase database. Database rules make every account see **only its own records**; visitors who are not signed in get nothing.
- Sign-ups are switched off: only the existing account can sign in.
- The app contains only the project's *publishable* key, which is designed to be public. No passwords or secret keys are in the app or the repository.
- Signing out stops syncing on that device only. Records stay on the device and in your account.

## Free plan notes

Supabase's free plan pauses a project after about a week with **no** activity. Normal daily use keeps it awake. If it ever pauses, records keep working on each device; the project owner can resume it from the Supabase dashboard and syncing continues.
