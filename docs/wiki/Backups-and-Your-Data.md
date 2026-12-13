## Where your data lives

- **On each device:** in the browser's own database for this site (IndexedDB), plus an emergency copy. Nothing uses cookies.
- **In your account,** if you signed in to [cloud sync](Cloud-Sync-and-Devices).

The app asks the browser to protect its storage from automatic clean-up; **Settings → Protected storage** shows whether it agreed. Protected or not, **clearing "cookies and site data" yourself deletes the device's copy**, which is why backups or sync matter.

## Backups

**Settings → Backups & moving between devices**

- **Download backup:** a complete JSON file of this device's records.
- **Send to another device** (phones): opens the share sheet so you can send the file by WhatsApp, Drive, email, etc.
- **Merge a backup from another device:** choose a backup file. Merging combines both sides: the more recently edited copy of each session wins, deletions are honoured, the running timer is left alone, and merging the same file twice changes nothing.
- **Automatic backup folder** (Chrome/Edge on a computer): choose a folder (ideally a Google Drive or OneDrive folder) and a backup file is written there a few seconds after every change. After a browser restart it may ask for permission again: press **Resume automatic backups**.
- **Reminder:** the sidebar shows how long ago you last backed up and turns amber when it's overdue (default 3 days, adjustable). While cloud sync is working, a recent sync counts as a backup.

## Moving data without cloud sync

1. On the device with the new records: **Send to another device** or **Download backup**.
2. On the other device: **Merge a backup from another device**.

## Exports

**Settings → Spreadsheet export** (or **Export CSV** on History) downloads all sessions and secondary activities, including focus, distraction, productivity and low-productivity reasons, for Excel or Google Sheets.

## Importing the old Excel tracker

The original `study tracker.xlsx` import runs only on the owner's computer through the local development version, because the workbook is private and is never uploaded to GitHub. See [For Developers → Import the Excel history](For-Developers#import-the-excel-history). Once imported on a signed-in device, the history syncs to every other device.

## What is never published

The Excel workbook, your study records, backups and any secret keys are excluded from the public GitHub repository.
