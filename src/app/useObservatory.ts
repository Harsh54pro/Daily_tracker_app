import {useEffect, useMemo, useRef, useState} from 'react'
import {daily, day, recover, totals, transition, type Session, type State} from '../lib/engine'
import {initial, read, snapshot, write, type Store} from '../lib/db'
import {needsLowReason} from '../lib/insights'
import {canShareFiles, saveFile, sessionsCsv, shareFile} from '../lib/exporters'
import {backupDue, backupJson, deviceLabel, isBackup, mergeBackup} from '../lib/backup'
import {applyRows, emptySyncState, markSeen, pendingRows, prefsChanged, type SyncState} from '../lib/sync'
import {cloudConfigured, currentUser, onAuthChange, pull, push, sendLink, signOut, arrivedFromLink, linkError, type CloudUser} from '../lib/cloud'
import {errorText} from '../lib/errors'
import {readLocal, writeLocal} from '../lib/db'
import {canonical, createNode, isSessionKind, mergeNodeLists, resolveSnapshot, resolver, type GraphNode, type NodeKind} from '../lib/graph'
import {chooseFolder, folderStatus, forgetFolder, resumeFolder, writeToFolder, type AutoBackupStatus} from '../lib/autoBackup'
import {palette, type AppState, type CloudStatus, type FocusDraft, type ImportData, type Modal, type Page} from './context'

/** Hash routing; a sign-in link's #access_token=… or #error=… lands on Settings. */
const pageFromHash = (): Page => { const h = decodeURIComponent(location.hash.slice(1)); return h.includes('=') ? 'Settings' : h === 'Projects & tags' ? 'Library' : (h as Page) || 'Today' }
const typingTarget = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))
interface DocumentPiP { requestWindow: (o: {width: number; height: number}) => Promise<Window> }
const documentPiP = () => (window as unknown as {documentPictureInPicture?: DocumentPiP}).documentPictureInPicture

/** All application state and side effects. Pages read it through `useApp()`. */
export function useObservatory() {
  const [store, setStore] = useState<Store>(initial)
  const [ready, setReady] = useState(false)
  const [page, setPage] = useState<Page>(pageFromHash)
  const [now, setNow] = useState(Date.now())
  const [online, setOnline] = useState(navigator.onLine)
  const [error, setError] = useState('')
  const [toast, setToast] = useState<{text: string; action?: {label: string; run: () => void}; id: number} | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [celebrate, setCelebrate] = useState({n: 0, big: false})
  const [modal, setModal] = useState<Modal>(null)
  const [detail, setDetail] = useState<Session | null>(null)
  const [reasonFor, setReasonFor] = useState<string | null>(null)
  const [importData, setImportData] = useState<ImportData | null>(null)
  const [importPreview, setImportPreview] = useState(false)
  const [more, setMore] = useState(false)
  const [search, setSearch] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('All subjects')
  const [dateFilter, setDateFilter] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [folder, setFolder] = useState<{status: AutoBackupStatus; name?: string}>({status: 'unsupported'})
  const [revision, setRevision] = useState(0)
  const [mini, setMini] = useState<Window | null>(null)
  const [draft, setDraftState] = useState<FocusDraft>({tagIds: [], intention: '', mode: 'open', focusMinutes: 25, breakMinutes: 5, cycles: 4})
  const current = useRef(store); current.current = store
  const writeQueue = useRef(Promise.resolve())
  const owner = useRef(false)
  const readyRef = useRef(false); readyRef.current = ready
  const [cloud, setCloud] = useState<{user: CloudUser | null; status: CloudStatus; lastSyncAt?: number; message?: string}>({user: null, status: cloudConfigured ? 'signed-out' : 'off'})
  const userRef = useRef<CloudUser | null>(null)
  const syncJob = useRef<Promise<void> | null>(null)
  const syncAgain = useRef(false)
  const syncRef = useRef<() => Promise<void>>(async () => {})

  useEffect(() => {
    let alive = true
    const boot = async () => {
      try {
        const value = await read()
        if (alive) { setStore(snapshot() ?? value); setReady(true) }
      } catch {
        if (alive) {
          const value = snapshot()
          if (value) setStore(value)
          setError('IndexedDB is unavailable. Recording is disabled to avoid losing your work.')
          setReady(false)
        }
      }
      // Ask the browser not to evict this site's storage under pressure. Chrome grants silently for engaged or installed sites.
      if (navigator.storage?.persisted) {
        const already = await navigator.storage.persisted()
        const granted = already || await navigator.storage.persist().catch(() => false)
        if (alive) setPersisted(granted)
      }
      folderStatus().then(f => { if (alive) setFolder(f) }).catch(() => {})
    }
    void boot()
    // One recording tab at a time. The lock is held until this effect is cleaned up or the tab closes.
    let release = () => {}
    if (navigator.locks) void navigator.locks.request('observatory-writer', {ifAvailable: true}, async lock => {
      if (!lock) { if (alive) setError('This tracker is already open in another tab. Close that tab and refresh here to record.'); return }
      owner.current = true
      await new Promise<void>(resolve => { release = resolve })
    })
    else owner.current = true
    const timer = setInterval(() => setNow(Date.now()), 1000)
    const connection = () => setOnline(navigator.onLine)
    const hash = () => setPage(pageFromHash())
    window.addEventListener('online', connection)
    window.addEventListener('offline', connection)
    window.addEventListener('hashchange', hash)
    // The workbook preview is served only by the local dev server (vite.config.ts); never requested in production.
    if (import.meta.env.DEV) fetch('/__local/workbook').then(r => r.ok ? r.json() : null).then(v => { if (v?.records && alive) setImportData(v) }).catch(() => {})
    return () => {
      alive = false; clearInterval(timer); owner.current = false; release()
      window.removeEventListener('online', connection)
      window.removeEventListener('offline', connection)
      window.removeEventListener('hashchange', hash)
    }
  }, [])

  useEffect(() => { document.documentElement.dataset.theme = store.preferences.dark ? 'dark' : 'light' }, [store.preferences.dark])

  function go(p: Page) { location.hash = encodeURIComponent(p); setPage(p); setMore(false) }
  function notify(text: string, action?: {label: string; run: () => void}) {
    clearTimeout(toastTimer.current)
    setToast({text, action, id: Date.now()})
    toastTimer.current = setTimeout(() => setToast(null), action ? 7000 : 4000)
  }
  /** Persist a mutation. `quiet` changes (backup bookkeeping) do not trigger another automatic backup. */
  function update(fn: (s: Store) => Store, quiet = false, fromSync = false) {
    if (!readyRef.current || !owner.current) { setError('Recording unavailable: close any other tracker tab, then refresh.'); return }
    let value = fn(current.current)
    // Stamp shared preference edits so the newest settings win across devices (not for changes pulled from the cloud).
    if (!fromSync && prefsChanged(current.current.preferences, value.preferences)) value = {...value, prefsUpdatedAt: Date.now()}
    try { localStorage.setItem('observatory-emergency', JSON.stringify(value)) } catch { setError('Browser storage is full. Export your records and free space before recording.'); return }
    current.current = value
    setStore(value)
    if (!quiet) setRevision(r => r + 1)
    writeQueue.current = writeQueue.current.then(() => write(value)).catch(() => setError('Could not save to IndexedDB. A recovery copy remains in this browser; export a backup.'))
  }
  /** Move a completed session into history and ask for a reason if it fell below the threshold. */
  /** Saves a finished session. Returns true when it carried today past the daily goal. */
  function complete(next: Session) {
    const s0 = current.current, t = day(Date.now()), goal = s0.preferences.daily * 3600
    const before = daily(s0.sessions, t).focus, after = daily([...s0.sessions, next], t).focus
    const reached = goal > 0 && before < goal && after >= goal
    update(s => ({...s, active: null, sessions: [...s.sessions, next]}))
    if ((totals(next, Date.now())?.focus ?? 0) >= 60) setCelebrate(c => ({n: c.n + 1, big: reached}))
    if (needsLowReason(next, s0.preferences.lowProductivity.threshold)) setReasonFor(next.id)
    return reached
  }

  // Reconstruct overdue Pomodoro boundaries from timestamps (see IMPLEMENTATION_PLAN recovery policy).
  useEffect(() => {
    if (!ready || !owner.current || !store.active) return
    try {
      const next = recover(store.active, now)
      if (next !== store.active) {
        if (next.events.at(-1)?.state === 'COMPLETED') complete(next)
        else update(s => ({...s, active: next}))
      }
    } catch (e) { setError(String(e)) }
  }, [now, ready, store.active])

  // A hidden main tab can be throttled to one timer per minute; the visible mini window keeps the clock ticking.
  useEffect(() => {
    if (!mini) return
    const id = mini.setInterval(() => setNow(Date.now()), 1000)
    return () => mini.clearInterval(id)
  }, [mini])

  // Automatic backup to the chosen folder, a few seconds after the last change.
  useEffect(() => {
    if (!revision || folder.status !== 'on') return
    const t = setTimeout(() => {
      writeToFolder(`observatory-backup-${deviceLabel()}.json`, backupJson(current.current, deviceLabel()))
        .then(() => update(s => ({...s, lastBackupAt: Date.now()}), true))
        .catch(() => folderStatus().then(setFolder).catch(() => {}))
    }, 4000)
    return () => clearTimeout(t)
  }, [revision, folder.status])

  // ---- Cloud sync (Supabase). Only the tab that holds the recording lock syncs. ----
  function setUser(u: CloudUser | null) {
    const changed = userRef.current?.id !== u?.id
    userRef.current = u
    if (!u) { setCloud({user: null, status: cloudConfigured ? 'signed-out' : 'off'}); return }
    setCloud(c => ({...c, user: u, status: changed ? 'syncing' : c.status}))
    if (changed) readLocal<SyncState>(`sync:${u.id}`).then(s => setCloud(c => ({...c, lastSyncAt: s?.syncedAt}))).catch(() => {})
  }
  useEffect(() => {
    if (!cloudConfigured) return
    let alive = true, off = () => {}
    currentUser().then(u => {
      if (!alive) return
      setUser(u)
      if (arrivedFromLink) {
        if (u) notify('Signed in. Syncing your records…')
        else setError(linkError && /expired|invalid/i.test(linkError)
          ? 'That sign-in link has expired or was already used. Each link works once: request a new one in Settings → Cloud sync.'
          : `Sign-in failed${linkError ? `: ${linkError}` : ''}. Request a new link in Settings → Cloud sync.`)
        history.replaceState(null, '', location.pathname + '#Settings')
        setPage('Settings')
      }
    }).catch(() => {})
    void onAuthChange(u => { if (alive) setUser(u) }).then(f => { if (alive) off = f; else f() })
    return () => { alive = false; off() }
  }, [])

  async function runSync(): Promise<void> {
    const user = userRef.current
    if (!user || !readyRef.current) return
    if (!owner.current) { setCloud(c => ({...c, status: 'error', message: 'This app is open in another tab, which does the syncing. Close the other tab and refresh here.'})); return }
    if (syncJob.current) { syncAgain.current = true; return syncJob.current }
    if (!navigator.onLine) { setCloud(c => ({...c, status: 'offline'})); return }
    const job = (async () => {
      setCloud(c => ({...c, status: 'syncing'}))
      try {
        const key = `sync:${user.id}`
        let state = (await readLocal<SyncState>(key)) ?? emptySyncState()
        const {rows, last} = await pull(state.pulledAt)
        if (rows.length && applyRows(current.current, rows).changed) update(s => applyRows(s, rows).store, false, true)
        state = markSeen({...state, pulledAt: last}, rows)
        await writeLocal(key, state)
        // Library rows go last and separately: if the server rejects them (an older database), sessions and the rest still sync.
        const pending = pendingRows(current.current, state)
        const rest = pending.filter(r => r.kind !== 'node'), nodeRows = pending.filter(r => r.kind === 'node')
        if (rest.length) { await push(user.id, rest); state = markSeen(state, rest); await writeLocal(key, state) }
        if (nodeRows.length) { await push(user.id, nodeRows); state = markSeen(state, nodeRows) }
        state = {...state, syncedAt: Date.now()}
        await writeLocal(key, state)
        if (userRef.current?.id === user.id) setCloud(c => ({...c, status: 'synced', lastSyncAt: state.syncedAt, message: undefined}))
      } catch (e) {
        setCloud(c => ({...c, status: navigator.onLine ? 'error' : 'offline', message: errorText(e)}))
      }
    })()
    syncJob.current = job
    try { await job } finally { syncJob.current = null }
    if (syncAgain.current) { syncAgain.current = false; void syncRef.current() }
  }
  syncRef.current = runSync

  // Sync on sign-in, a few seconds after each change, when the connection returns or the app comes back into view, and every minute.
  useEffect(() => { if (cloud.user && ready) void syncRef.current() }, [cloud.user?.id, ready])
  useEffect(() => {
    if (!revision || !cloud.user) return
    const t = setTimeout(() => void syncRef.current(), 3000)
    return () => clearTimeout(t)
  }, [revision, cloud.user?.id])
  useEffect(() => {
    if (!cloud.user) return
    const run = () => { if (document.visibilityState === 'visible') void syncRef.current() }
    const id = setInterval(run, 60_000)
    window.addEventListener('online', run)
    document.addEventListener('visibilitychange', run)
    return () => { clearInterval(id); window.removeEventListener('online', run); document.removeEventListener('visibilitychange', run) }
  }, [cloud.user?.id])

  const today = day(now), p = store.preferences, active = store.active
  const syncedRecently = !!cloud.lastSyncAt && now - cloud.lastSyncAt < p.backupReminderDays * 86400000
  const all = active ? [...store.sessions, active] : store.sessions
  const subjects = Array.from(new Set([...p.subjects, ...store.sessions.filter(s => !s.secondary).map(s => s.subject)])).sort()
  const aims = Array.from(new Set([...p.aims, ...store.sessions.map(s => s.aim).filter(Boolean)]))
  const graphResolver = useMemo(() => resolver(store.nodes), [store.nodes])

  /** Change the graph. With a message, a toast offers Undo, which restores the previous nodes as a new edit so it syncs. */
  function editGraph(fn: (nodes: GraphNode[]) => GraphNode[], message?: string): boolean {
    const before = current.current.nodes
    let next: GraphNode[]
    try { next = fn(before) } catch (e) { setError(e instanceof Error ? e.message : String(e)); return false }
    update(s => ({...s, nodes: next}))
    if (message) notify(message, {label: 'Undo', run: () => update(s => {
      const prev = new Map(before.map(n => [n.id, n])), stamp = Date.now()
      return {...s, nodes: s.nodes.map(n => { const old = prev.get(n.id); return old && JSON.stringify(old) !== JSON.stringify(n) ? {...old, updatedAt: stamp} : n })}
    })})
    return true
  }
  /** Find or create a node; returns it so a picker can select it straight away. */
  function addNode(input: {name: string; kind: NodeKind; parentId?: string}): GraphNode | null {
    try {
      const r = createNode(current.current.nodes, input)
      // New, or an archived one restored (newer edit time): fold it into the latest state.
      if (r.nodes !== current.current.nodes) update(s => ({...s, nodes: mergeNodeLists(s.nodes, [r.node])}))
      return r.node
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); return null }
  }

  function startSession(override: Partial<FocusDraft> = {}) {
    if (active) { go('Focus'); return }
    const d = {...draft, ...override}
    if (Object.keys(override).length) setDraftState(d)
    // Sessions belong to a topic or a project; a whole field or subject is never something you study at once.
    if (!d.nodeId || !isSessionKind(canonical(d.nodeId, graphResolver.index)?.kind)) { go('Focus'); notify('Pick the topic or project you’re working on, then start.'); return }
    // Plain-text snapshot of the path at this moment; later edits to the graph never change it.
    const snap = resolveSnapshot(d.nodeId, d.aimId, d.tagIds, graphResolver.index)
    const intention = d.intention.trim().slice(0, 200)
    const session: Session = {
      id: crypto.randomUUID(), date: today, subject: snap.subject || 'General', project: snap.project, aim: snap.aim,
      method: d.mode === 'open' ? 'Open-ended focus' : 'Pomodoro',
      tags: snap.tags, notes: '', source: 'timer', nodeId: d.nodeId,
      ...(d.aimId && snap.aim ? {aimId: d.aimId} : {}), ...(d.tagIds.length ? {tagIds: d.tagIds} : {}), ...(intention ? {intention} : {}),
      events: [{at: Date.now(), state: 'FOCUSING', type: 'SESSION_STARTED'}], cycle: 1,
      ...(d.mode === 'pomodoro' ? {config: {focus: d.focusMinutes * 60, rest: d.breakMinutes * 60, cycles: d.cycles}} : {}),
    }
    setDraftState(x => ({...x, intention: ''}))
    update(s => ({...s, active: session}))
    go('Focus')
  }

  function changeState(state: Exclude<State, 'CANCELLED'>, type?: string) {
    const live = current.current.active
    if (!live) return
    try {
      let next = transition(recover(live), state, Date.now(), type)
      if (live.events.at(-1)?.state === 'SCHEDULED_BREAK' && (state === 'FOCUSING' || state === 'DISTRACTED')) next = {...next, cycle: (live.cycle ?? 1) + 1}
      if (next.events.at(-1)?.state === 'COMPLETED') {
        const reached = complete(next)
        notify(reached ? `Daily goal reached: ${current.current.preferences.daily}h of focus today. Well done.` : 'Session saved. Your time is accounted for.')
        go('Today')
      } else update(s => ({...s, active: next}))
    } catch (e) { setError(String(e)) }
  }

  /** Space: pause / resume / skip break. Shift+F: finish. Escape: close the top dialog. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (reasonFor) setReasonFor(null)
        else if (detail) setDetail(null)
        else if (modal) setModal(null)
        else if (importPreview) setImportPreview(false)
        else if (more) setMore(false)
        return
      }
      if (typingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey || modal || detail || reasonFor || importPreview) return
      const state = current.current.active?.events.at(-1)?.state
      if (e.code === 'Space' && current.current.active) {
        e.preventDefault()
        changeState(state === 'FOCUSING' ? 'DISTRACTED' : 'FOCUSING', state === 'SCHEDULED_BREAK' ? 'BREAK_SKIPPED' : undefined)
      } else if (e.key === 'F' && e.shiftKey && current.current.active) {
        e.preventDefault()
        changeState('COMPLETED')
      }
    }
    window.addEventListener('keydown', onKey)
    mini?.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); mini?.removeEventListener('keydown', onKey) }
  })

  function exportData(csv = false) {
    if (csv) { saveFile(`observatory-${today}.csv`, sessionsCsv(store.sessions, store.nodes), 'text/csv'); notify('CSV downloaded'); return }
    saveFile(`observatory-backup-${deviceLabel()}-${today}.json`, backupJson(store, deviceLabel()))
    update(s => ({...s, lastBackupAt: Date.now()}), true)
    notify('Backup downloaded. Keep it somewhere off this device.')
  }

  async function shareBackup() {
    try {
      if (await shareFile(`observatory-backup-${deviceLabel()}-${today}.json`, backupJson(current.current, deviceLabel()))) {
        update(s => ({...s, lastBackupAt: Date.now()}), true)
        notify('Backup shared')
      }
    } catch { setError('Sharing failed. Use “Download backup” instead.') }
  }

  async function restoreBackup(file: File) {
    try {
      const data: unknown = JSON.parse(await file.text())
      if (!isBackup(data)) throw new Error('invalid')
      const result = mergeBackup(current.current, data)
      update(() => result.store)
      notify(result.added + result.updated + result.removed
        ? `Merged: ${result.added} added, ${result.updated} updated, ${result.removed} removed`
        : 'Already up to date — nothing new in that backup')
    } catch { setError('Could not read this backup. Choose a valid Observatory JSON backup.') }
  }

  function deleteRecord(id: string) {
    update(s => ({...s, sessions: s.sessions.filter(x => x.id !== id), goals: s.goals.filter(g => g.id !== id), tombstones: {...s.tombstones, [id]: Date.now()}}))
  }

  async function toggleMini() {
    if (mini) { mini.close(); setMini(null); return }
    const api = documentPiP()
    if (!api) return
    try {
      const w = await api.requestWindow({width: 320, height: 210})
      w.addEventListener('pagehide', () => setMini(null))
      setMini(w)
    } catch { setError('Could not open the mini timer window.') }
  }

  const app: AppState = {
    store, update, ready, online, now, today, all, active, subjects, aims, projects: p.projects,
    page, go, notify, error, setError, setModal, setDetail, askReason: setReasonFor,
    importData, setImportPreview,
    filters: {search, setSearch, subject: subjectFilter, setSubject: setSubjectFilter, date: dateFilter, setDate: setDateFilter, lowOnly, setLowOnly},
    draft, setDraft: patch => setDraftState(d => ({...d, ...patch})),
    graph: {resolver: graphResolver, edit: editGraph, add: addNode},
    startSession, changeState, exportData, deleteRecord,
    backup: {
      lastAt: store.lastBackupAt, due: backupDue(store, now) && !syncedRecently,
      now: () => exportData(), share: canShareFiles() ? shareBackup : null, restore: restoreBackup,
      folder: {
        ...folder,
        choose: () => { chooseFolder().then(name => { setFolder({status: 'on', name}); setRevision(r => r + 1); notify(`Automatic backups will be saved in “${name}”`) }).catch(e => { if (e?.name !== 'AbortError') setError('Could not use that folder.') }) },
        resume: () => { resumeFolder().then(ok => { if (ok) { setFolder(f => ({...f, status: 'on'})); setRevision(r => r + 1) } }).catch(() => {}) },
        turnOff: () => { forgetFolder().then(() => setFolder({status: 'off'})).catch(() => {}) },
      },
      persisted,
      requestPersist: () => { navigator.storage?.persist?.().then(setPersisted).catch(() => setPersisted(false)) },
    },
    mini: {supported: !!documentPiP(), open: !!mini, toggle: () => { void toggleMini() }},
    cloud: {
      status: cloud.status, email: cloud.user?.email, lastSyncAt: cloud.lastSyncAt, message: cloud.message,
      sendLink,
      signOut: async () => { await signOut(); setUser(null); notify('Signed out. Records stay on this device.') },
      syncNow: () => { void syncRef.current() },
    },
    subjectColor: subject => palette[Math.max(0, subjects.indexOf(subject)) % palette.length],
  }
  // Keep the detail dialog in step with edits (e.g. a reason added after opening it).
  const liveDetail = detail ? store.sessions.find(s => s.id === detail.id) ?? detail : null
  const reasonSession = reasonFor ? store.sessions.find(s => s.id === reasonFor) ?? null : null
  return {app, ui: {toast, dismissToast: () => setToast(null), celebrate, modal, detail: liveDetail, reasonSession, closeReason: () => setReasonFor(null), importPreview, more, setMore, miniWindow: mini}}
}
