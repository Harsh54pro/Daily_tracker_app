import {useState, type FormEvent} from 'react'
import {Cloud, CloudOff, LogOut, RefreshCw} from 'lucide-react'
import {useApp} from '../../app/context'
import {Panel} from '../../components/ui'

/** "Synced just now" / "Synced 5 min ago" / "Synced 2 days ago". */
export function syncAgeText(at: number | undefined, now: number): string {
  if (!at) return 'Not synced yet'
  const min = Math.floor((now - at) / 60000)
  if (min < 1) return 'Synced just now'
  if (min < 60) return `Synced ${min} min ago`
  const h = Math.floor(min / 60)
  return h < 24 ? `Synced ${h} h ago` : `Synced ${Math.floor(h / 24)} days ago`
}

export function syncStatusText(status: string, at: number | undefined, now: number): string {
  return status === 'syncing' ? 'Syncing…' : status === 'offline' ? 'Offline · will sync when back online' : status === 'error' ? 'Sync failed · will retry' : syncAgeText(at, now)
}

export function CloudPanel() {
  const {cloud, now, notify} = useApp()
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  if (cloud.status === 'off') return null

  const send = (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setProblem('')
    const to = email.trim()
    cloud.sendLink(to)
      .then(() => { setSentTo(to); notify('Sign-in link sent. Check your email.') })
      .catch(err => setProblem(/rate limit/i.test(String(err?.message)) ? 'Too many emails sent recently. Wait an hour and try again.' : err?.message || 'Could not send the email. Try again.'))
      .finally(() => setBusy(false))
  }

  if (cloud.status === 'signed-out') return <Panel title="Cloud sync" meta={<span className="badge"><CloudOff size={13}/>Off</span>}>
    <p className="subtle">Sign in with your email on each phone and computer. Every session, goal, plan and review then syncs automatically, and you keep working offline. Records already on this device are added to your account.</p>
    {!sentTo
      ? <form className="sync-form" onSubmit={send}>
          <input aria-label="Email for cloud sync" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)}/>
          <button className="button primary" disabled={busy}>{busy ? 'Sending…' : 'Email me a sign-in link'}</button>
        </form>
      : <div className="sync-sent">
          <p><strong>Check your email ({sentTo}).</strong> Open the link in the browser you use for this app; it signs that browser in. If it opens somewhere else, copy the link and paste it into this browser’s address bar instead. Each link works once. It can take a minute, so check spam too.</p>
          <button className="button" onClick={() => setSentTo('')}>Use another email</button>
        </div>}
    {problem && <p className="form-error" role="alert">{problem}</p>}
  </Panel>

  return <Panel title="Cloud sync" meta={<span className={`badge${cloud.status === 'error' ? ' warn' : ''}`}><Cloud size={13}/>{cloud.status === 'error' ? 'Problem' : 'On'}</span>}>
    <div className="setting-row">
      <div><strong>{cloud.email}</strong><p>{syncStatusText(cloud.status, cloud.lastSyncAt, now)}. Changes sync a few seconds after you make them, and every minute while the app is open.</p>
        {cloud.status === 'error' && cloud.message && <p className="form-error">{cloud.message}</p>}</div>
      <div className="setting-actions">
        <button className="button" disabled={cloud.status === 'syncing'} onClick={cloud.syncNow}><RefreshCw size={15}/>Sync now</button>
        <button className="button" onClick={() => void cloud.signOut()}><LogOut size={15}/>Sign out</button>
      </div>
    </div>
    <p className="subtle">Signing out stops syncing on this device only. Your records stay here and in your account.</p>
  </Panel>
}
