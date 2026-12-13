import {useApp} from '../app/context'

/** "Backed up today" / "Last backup 4 days ago" / "Never backed up", styled by urgency. */
export function backupAgeText(lastAt: number | undefined, now: number): string {
  if (!lastAt) return 'Never backed up'
  const days = Math.floor((now - lastAt) / 86400000)
  return days <= 0 ? 'Backed up today' : days === 1 ? 'Last backup yesterday' : `Last backup ${days} days ago`
}

export function BackupAge() {
  const {backup, now} = useApp()
  return <span className={`badge${backup.due ? ' warn' : ''}`}>{backupAgeText(backup.lastAt, now)}</span>
}
