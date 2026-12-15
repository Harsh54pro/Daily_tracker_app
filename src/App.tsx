import {Activity, AlertTriangle, ArrowDownToLine, ArrowRight, BarChart3, Check, ChevronRight, ClipboardCheck, DatabaseBackup, Focus, Network, History, LayoutDashboard, Leaf, Moon, MoreHorizontal, PictureInPicture2, Play, Plus, Settings, Share2, ShieldCheck, Sun, Target, WifiOff, X} from 'lucide-react'
import type {ComponentType} from 'react'
import {flushSync} from 'react-dom'
import {duration, totals} from './lib/engine'
import {AppProvider, type Page} from './app/context'
import {useObservatory} from './app/useObservatory'
import {TodayPage} from './features/today/TodayPage'
import {FocusPage} from './features/focus/FocusPage'
import {ActivitiesPage} from './features/activities/ActivitiesPage'
import {HistoryPage} from './features/history/HistoryPage'
import {AnalyticsPage} from './features/analytics/AnalyticsPage'
import {GoalsPage} from './features/goals/GoalsPage'
import {LibraryPage} from './features/projects/LibraryPage'
import {SettingsPage} from './features/settings/SettingsPage'
import {LogDialog} from './features/dialogs/LogDialog'
import {LowReasonDialog} from './features/dialogs/LowReasonDialog'
import {SessionDetail} from './features/dialogs/SessionDetail'
import {ImportPreview} from './features/dialogs/ImportPreview'
import {PlanDialog} from './features/dialogs/PlanDialog'
import {ReviewPage} from './features/review/ReviewPage'
import {MiniTimer} from './components/MiniTimer'
import {Celebration} from './components/motion'
import {backupAgeText} from './components/BackupAge'
import {syncStatusText} from './features/settings/CloudPanel'

const nav = [{name: 'Today', icon: LayoutDashboard}, {name: 'Focus', icon: Focus}, {name: 'Activities', icon: Leaf}, {name: 'History', icon: History}, {name: 'Analytics', icon: BarChart3}, {name: 'Review', icon: ClipboardCheck}, {name: 'Goals', icon: Target}, {name: 'Library', icon: Network}] as const

const headings: Record<Page, [string, string]> = {
  'Today': ['A little more intentional.', 'A clear view of your time, your focus, and what comes next.'],
  'Focus': ['Make room for deep work.', 'One thing at a time. Every pause and every return counts.'],
  'Analytics': ['See the bigger picture.', 'Real records. Calendar-day averages. A clearer sense of progress.'],
  'History': ['Every session, accounted for.', 'Small, deliberate steps. A record you can look back on.'],
  'Review': ['Look back to plan ahead.', 'One week at a time: what you planned, what happened, and what to change.'],
  'Goals': ['Give your time a direction.', 'Small, deliberate steps. A record you can look back on.'],
  'Activities': ['Progress beyond the desk.', 'Small, deliberate steps. A record you can look back on.'],
  'Library': ['Everything you work on, in one place.', 'Fields, subjects and topics; the aims they serve; your tags.'],
  'Settings': ['Make it your own.', 'Your preferences, your records, and a way to take them with you.'],
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('') || '·'
const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'Your'

export default function App() {
  const {app, ui} = useObservatory()
  const {store, update, ready, online, now, active, page, go, error, setError, setModal, startSession, setDraft, exportData, importData, backup, mini, cloud} = app
  const p = store.preferences
  if (!ready && !error) return <div className="loading">Opening your observatory…</div>
  const state = active?.events.at(-1)?.state, at = active ? totals(active, now) : null
  const pages: Record<Page, ComponentType> = {
    'Today': TodayPage, 'Focus': FocusPage, 'Activities': ActivitiesPage, 'History': HistoryPage,
    'Analytics': AnalyticsPage, 'Review': ReviewPage, 'Goals': GoalsPage, 'Library': LibraryPage, 'Settings': SettingsPage,
  }
  const Current = pages[page] ?? TodayPage
  const [title, subtitle] = headings[page] ?? headings.Today
  const toggleTheme = (e: {clientX: number; clientY: number}) => {
    const flip = () => update(s => ({...s, preferences: {...s.preferences, dark: !p.dark}}))
    const doc = document as Document & {startViewTransition?: (cb: () => void) => unknown}
    if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return flip()
    document.documentElement.style.setProperty('--vt-x', `${e.clientX}px`)
    document.documentElement.style.setProperty('--vt-y', `${e.clientY}px`)
    doc.startViewTransition(() => flushSync(flip))
  }

  return <AppProvider value={app}>
    <div className="app">
      <aside className="sidebar">
        <a className="brand" href="#Today"><span><Activity size={23}/></span><div>observatory<small>TIME, WITH INTENTION</small></div></a>
        <div className="workspace"><span className="avatar">{initials(p.name)}</span><div>{firstName(p.name)}’s workspace<small>Personal observatory</small></div><span className="beta">BETA</span></div>
        <div className="nav-label">WORKSPACE</div>
        <nav>{nav.map(n => <button key={n.name} className={page === n.name ? 'selected' : ''} aria-current={page === n.name ? 'page' : undefined} onClick={() => go(n.name)}><n.icon size={19}/>{n.name}{n.name === 'Focus' && active && <i className="live-dot"/>}</button>)}</nav>
        <div className="sidebar-bottom">
          <button className={`local-note${backup.due ? ' due' : ''}`} onClick={() => go('Settings')}>{backup.due ? <DatabaseBackup size={17}/> : <ShieldCheck size={17}/>}<div>{cloud.email ? 'Cloud sync on' : 'Saved on this device'}<small>{cloud.email ? syncStatusText(cloud.status, cloud.lastSyncAt, now) : backupAgeText(backup.lastAt, now)}</small></div></button>
          <button className={page === 'Settings' ? 'selected' : ''} onClick={() => go('Settings')}><Settings size={18}/>Settings & data</button>
          <div className="profile"><span className="avatar">{initials(p.name)}</span><div>{p.name}<small>Personal account · {cloud.email ? 'Synced' : 'Local'}</small></div><button className="icon-btn" aria-label="Toggle theme" onClick={toggleTheme}>{p.dark ? <Sun size={18}/> : <Moon size={18}/>}</button></div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div><span className="breadcrumb">Workspace</span><ChevronRight size={13}/><span>{page}</span></div>
          <div>{mini.supported && <button className="icon-btn" aria-label={mini.open ? 'Close mini timer' : 'Pop out mini timer'} title="Mini timer (stays on top)" onClick={mini.toggle}><PictureInPicture2 size={17}/></button>}<span className="save-status">{online ? <><i/>Saved locally</> : <><WifiOff size={14}/>Offline · saved locally</>}</span><button className="icon-btn" aria-label="Open settings" onClick={() => go('Settings')}><Settings size={17}/></button></div>
        </header>
        <main>
          <div className="page-heading" key={`heading-${page}`}>
            <div className="eyebrow">{page === 'Today' ? new Date(now).toLocaleDateString('en-IN', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata'}) : `YOUR PERSONAL OBSERVATORY / ${page.toUpperCase()}`}</div>
            <div className="heading-row">
              <div><h1>{title}</h1><p>{subtitle}</p></div>
              {page === 'Today' ? <button className="button primary" onClick={() => { if (active) go('Focus'); else { setDraft({mode: 'open'}); startSession({mode: 'open'}) } }}><Play size={16} fill="currentColor"/>{active ? 'Return to session' : 'Start focus'}</button>
                : page === 'Goals' ? <button className="button primary" onClick={() => setModal('goal')}><Plus size={17}/>New goal</button>
                : page === 'Activities' ? <button className="button primary" onClick={() => setModal('activity')}><Plus size={17}/>Log activity</button>
                : page === 'History' ? <button className="button" onClick={() => exportData(true)}><ArrowDownToLine size={16}/>Export CSV</button>
                : null}
            </div>
          </div>
          {error && <div role="alert" className="error-banner"><AlertTriangle size={18}/>{error}<button className="icon-btn" onClick={() => setError('')} aria-label="Dismiss error"><X size={17}/></button></div>}
          {active && page !== 'Focus' && <button className="active-banner" onClick={() => go('Focus')}><span className="live-dot"/><strong>{state === 'DISTRACTED' ? 'Distraction recorded' : state === 'SCHEDULED_BREAK' ? 'Scheduled break' : 'Focus session in progress'}</strong><span>{active.subject} · {duration(at?.focus ?? 0)}</span><ArrowRight size={18}/></button>}
          {backup.due && page !== 'Settings' && <div className="backup-banner">
            <DatabaseBackup size={18}/>
            <span><strong>{backupAgeText(backup.lastAt, now)}</strong><small>{cloud.status === 'signed-out' ? 'Your records exist only in this browser. Turn on cloud sync in Settings, or keep a copy somewhere else.' : 'Your records exist only in this browser. Keep a copy somewhere else.'}</small></span>
            {backup.share && <button className="button primary" onClick={() => void backup.share!()}><Share2 size={15}/>Send</button>}
            <button className="button" onClick={backup.now}><ArrowDownToLine size={15}/>Back up</button>
          </div>}
          <div className="page-enter" key={`page-${page}`}><Current/></div>
          <footer><span><Activity size={13}/>A little clarity, every day.</span><span>Observatory <span className="version">v0.2 beta</span></span></footer>
        </main>
      </div>
      <nav className="mobile-nav">
        {nav.filter(n => ['Today', 'Focus', 'Analytics', 'History'].includes(n.name)).map(n => <button key={n.name} className={page === n.name ? 'selected' : ''} onClick={() => go(n.name)}><n.icon size={21}/><span>{n.name}</span></button>)}
        <button className={ui.more ? 'selected' : ''} onClick={() => ui.setMore(!ui.more)}><MoreHorizontal size={21}/><span>More</span></button>
      </nav>
      {ui.more && <div className="more-menu">{(['Review', 'Goals', 'Activities', 'Library', 'Settings'] as Page[]).map(v => <button key={v} onClick={() => go(v)}>{v}<ArrowRight size={15}/></button>)}</div>}
      {ui.toast && <div role="status" className="toast" key={ui.toast.id}><Check size={17}/><span>{ui.toast.text}</span>{ui.toast.action && <button className="toast-action" onClick={() => { ui.toast!.action!.run(); ui.dismissToast() }}>{ui.toast.action.label}</button>}</div>}
      {ui.modal?.startsWith('plan:') ? <PlanDialog key={ui.modal} date={ui.modal.slice(5)}/> : ui.modal && <LogDialog key={ui.modal} modal={ui.modal as 'manual' | 'activity' | 'goal'}/>}
      {ui.detail && <SessionDetail session={ui.detail}/>}
      {ui.importPreview && importData && <ImportPreview data={importData}/>}
      {ui.celebrate.n > 0 && <Celebration key={ui.celebrate.n} big={ui.celebrate.big}/>}
      {ui.miniWindow && <MiniTimer target={ui.miniWindow}/>}
      {ui.reasonSession && <LowReasonDialog key={ui.reasonSession.id} session={ui.reasonSession} onClose={ui.closeReason}/>}
    </div>
  </AppProvider>
}
