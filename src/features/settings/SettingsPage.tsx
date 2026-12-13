import {ArrowDownToLine, ArrowRight, FolderOpen, Moon, Share2, Sun, Upload} from 'lucide-react'
import type {LowProductivityRules} from '../../lib/insights'
import {useApp} from '../../app/context'
import {Field, Panel} from '../../components/ui'
import {BackupAge} from '../../components/BackupAge'
import {CloudPanel} from './CloudPanel'

function BackupPanel() {
  const {backup, store, update, cloud} = useApp()
  const f = backup.folder
  return <Panel title="Backups & moving between devices" meta={<BackupAge/>}>
    <p className="subtle">{cloud.status === 'off' || cloud.status === 'signed-out' ? 'Records live in this browser until you turn on cloud sync. ' : 'Cloud sync keeps your devices in step; a backup file is an extra copy you control. '}To switch between phone and laptop, send a backup from one device and merge it on the other. Merging combines both sides, keeps the most recent edit of each session, and never brings back deleted records, so it is safe to repeat.</p>
    <div className="setting-row">
      <div><strong>Back up now</strong><p>Download a complete JSON backup of this device.</p></div>
      <div className="setting-actions">
        {backup.share && <button className="button primary" onClick={() => void backup.share!()}><Share2 size={15}/>Send to another device</button>}
        <button className="button" onClick={backup.now}><ArrowDownToLine size={15}/>Download backup</button>
      </div>
    </div>
    <div className="setting-row">
      <div><strong>Merge a backup from another device</strong><p>Choose a backup file from your phone or laptop. Your current timer is left alone.</p></div>
      <label className="button file-button"><Upload size={15}/>Choose backup<input type="file" accept=".json,application/json" onChange={e => { const file = e.target.files?.[0]; if (file) void backup.restore(file); e.target.value = '' }}/></label>
    </div>
    {f.status !== 'unsupported' && <div className="setting-row">
      <div><strong>Automatic backup folder</strong><p>{f.status === 'on' ? <>Saving to “{f.name}” a few seconds after every change. Choose a Google Drive or OneDrive folder to keep a copy off this computer.</> : f.status === 'needs-permission' ? <>The browser needs your OK again to keep saving to “{f.name}”.</> : 'On this computer, save a backup file to a folder automatically after every change.'}</p></div>
      <div className="setting-actions">
        {f.status === 'needs-permission' && <button className="button primary" onClick={f.resume}>Resume automatic backups</button>}
        {f.status === 'on' && <button className="button" onClick={f.turnOff}>Turn off</button>}
        <button className="button" onClick={f.choose}><FolderOpen size={15}/>{f.status === 'off' ? 'Choose folder' : 'Change folder'}</button>
      </div>
    </div>}
    <div className="setting-row">
      <div><strong>Reminder</strong><p>Remind me on Today when the last backup is older than this.</p></div>
      <select aria-label="Backup reminder interval" className="compact-select" value={store.preferences.backupReminderDays} onChange={e => update(s => ({...s, preferences: {...s.preferences, backupReminderDays: Number(e.target.value)}}), true)}>
        {[1, 2, 3, 5, 7, 14].map(d => <option key={d} value={d}>{d === 1 ? 'Every day' : `${d} days`}</option>)}
      </select>
    </div>
    <div className="setting-row">
      <div><strong>Protected storage</strong><p>{backup.persisted ? 'The browser has agreed not to clear this site’s data automatically. Clearing browsing data yourself still removes it.' : backup.persisted === false ? 'The browser may clear this data when space runs low. Installing the app to your home screen or desktop usually allows protection.' : 'Checking…'}</p></div>
      {backup.persisted ? <span className="badge">Protected</span> : <button className="button" onClick={backup.requestPersist}>Ask again</button>}
    </div>
  </Panel>
}

export function SettingsPage() {
  const {store, update, exportData, notify, importData, setImportPreview} = useApp()
  const p = store.preferences, rules = p.lowProductivity
  const setRule = (key: keyof LowProductivityRules, value: number, min: number, max: number) => {
    if (Number.isFinite(value) && value >= min && value <= max) update(s => ({...s, preferences: {...s.preferences, lowProductivity: {...s.preferences.lowProductivity, [key]: Math.round(value)}}}))
  }
  return <div className="settings-grid">
    <CloudPanel/>
    <BackupPanel/>
    <Panel title="Your workspace">
      <div className="setting-row">
        <div><strong>Your name</strong><p>Shown in the sidebar and on your workspace.</p></div>
        <input className="name-input" aria-label="Your name" defaultValue={p.name} maxLength={60}
          onBlur={e => { const name = e.target.value.trim(); if (name && name !== p.name) { update(s => ({...s, preferences: {...s.preferences, name}})); notify('Name updated') } else e.target.value = p.name }}/>
      </div>
      <div className="setting-row"><div><strong>Appearance</strong><p>Choose a comfortable light or dark workspace.</p></div><button className="button" onClick={() => update(s => ({...s, preferences: {...s.preferences, dark: !p.dark}}))}>{p.dark ? <Sun size={16}/> : <Moon size={16}/>}{p.dark ? 'Light theme' : 'Dark theme'}</button></div>
      <div className="setting-row"><div><strong>Timezone</strong><p>Dates, goals, and midnight boundaries.</p></div><span className="badge">Asia/Kolkata</span></div>
      <div className="setting-row"><div><strong>Keyboard shortcuts</strong><p><kbd>Space</kbd> pause / resume / skip break · <kbd>Shift</kbd>+<kbd>F</kbd> finish session · <kbd>Esc</kbd> close a dialog. Shortcuts also work in the mini timer window.</p></div></div>
    </Panel>
    <Panel title="Low-productivity check">
      <p className="subtle">A session whose focus productivity is below the threshold asks for a reason when it ends. Today shows a warning once enough low sessions build up.</p>
      <div className="form-grid rules-grid">
        <Field label="Threshold · %"><input aria-label="Low productivity threshold" type="number" min="1" max="100" defaultValue={rules.threshold} onChange={e => setRule('threshold', Number(e.target.value), 1, 100)}/></Field>
        <Field label="Warn after · sessions"><input aria-label="Low productivity session count" type="number" min="1" max="50" defaultValue={rules.count} onChange={e => setRule('count', Number(e.target.value), 1, 50)}/></Field>
        <Field label="Within · days"><input aria-label="Low productivity window days" type="number" min="1" max="90" defaultValue={rules.windowDays} onChange={e => setRule('windowDays', Number(e.target.value), 1, 90)}/></Field>
      </div>
      <p className="subtle">Currently: warn when at least {rules.count} sessions in the last {rules.windowDays} days are below {rules.threshold}%. Imported workbook rows keep their original “Distractions” note as the reason.</p>
    </Panel>
    <Panel title="Spreadsheet export">
      <div className="setting-row"><div><strong>CSV export</strong><p>One row per completed session and secondary activity, including productivity and reasons. Not a backup: use a JSON backup to restore.</p></div><button className="button" onClick={() => exportData(true)}>Export CSV</button></div>
    </Panel>
    <Panel title="Excel migration">
      <p className="subtle">The source workbook is preserved. Aggregate historical productivity is an estimate; individual events are never fabricated.</p>
      {importData ? <>
        <div className="mini-stats"><div><strong>{importData.summary.studyRecords.toLocaleString()}</strong><span>valid study rows</span></div><div><strong>{importData.summary.activities}</strong><span>secondary activities</span></div><div><strong>{importData.issues.length}</strong><span>review findings</span></div></div>
        <button className="button primary" onClick={() => setImportPreview(true)}>Review import report<ArrowRight size={15}/></button>
        {store.importedAt && <p className="subtle">Last imported {new Date(store.importedAt).toLocaleString()}. Importing again is safe.</p>}
      </> : <p className="subtle">The workbook import runs from the development server on the computer that has the workbook. On other devices, merge a backup instead.</p>}
    </Panel>
    <Panel title="How your numbers work">
      <div className="definitions">
        <p><strong>Focus productivity</strong> = focus ÷ (focus + distraction). Planned breaks are excluded.</p>
        <p><strong>Overall utilization</strong> = focus ÷ wall-clock session duration.</p>
        <p><strong>Low-productivity session</strong> = focus productivity strictly below your threshold ({rules.threshold}%). Sessions with unknown productivity are never counted.</p>
        <p><strong>Moving averages</strong> include zero-study days and divide by the full calendar window.</p>
        <p><strong>Historical estimates</strong> use the workbook’s recorded duration × productivity. Unknown percentages remain unknown.</p>
        <p><strong>Pomodoro recovery</strong> reconstructs scheduled boundaries after suspension. Automatic cycles continue unless paused. Browser alarms are not guaranteed while suspended.</p>
        <p><strong>Backup merge</strong> combines records by ID; the more recently edited copy wins; deletions are remembered and applied on both devices.</p>
      </div>
    </Panel>
  </div>
}
