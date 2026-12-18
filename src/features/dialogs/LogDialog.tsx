import {useState, type FormEvent} from 'react'
import {Check, X} from 'lucide-react'
import {shift, type Goal, type Session} from '../../lib/engine'
import {lowReasonOptions} from '../../lib/insights'
import {useApp} from '../../app/context'
import {Field, ReasonChips} from '../../components/ui'
import {ChipPicker, NodePath, NodePicker} from '../../components/NodePicker'
import {useSuggestions} from '../../app/useSuggestions'
import {canonical, isSessionKind, resolveSnapshot} from '../../lib/graph'

/** Manual study log, secondary activity log, or new dated goal. */
export function LogDialog({modal}: {modal: 'manual' | 'activity' | 'goal'}) {
  const {store, update, now, today, active, subjects, projects, aims, draft, error, setError, setModal, notify, graph} = useApp()
  const {top, forNode, aims: aimList} = useSuggestions()
  const [nodeId, setNodeId] = useState(isSessionKind(canonical(draft.nodeId, graph.resolver.index)?.kind) ? draft.nodeId : undefined)
  const [aimId, setAimId] = useState(draft.aimId)
  const [tagIds, setTagIds] = useState<string[]>([])
  const [changingNode, setChangingNode] = useState(!nodeId)
  const threshold = store.preferences.lowProductivity.threshold
  const [productivity, setProductivity] = useState(100)
  const [reasons, setReasons] = useState<string[]>([])
  const [reasonNote, setReasonNote] = useState('')
  const low = modal === 'manual' && productivity < threshold
  const close = () => setModal(null)

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget), value = (n: string) => String(f.get(n) ?? '')
    if (modal === 'goal') {
      const goal: Goal = {id: crypto.randomUUID(), name: value('name'), target: Number(value('target')), start: value('date'), end: value('end'), subject: value('subject'), secondary: value('kind') === 'secondary', createdAt: Date.now(), ...(value('aim') ? {aim: value('aim')} : {})}
      if (goal.start > goal.end) { setError('Goal end date must be after its start.'); return }
      update(s => ({...s, goals: [...s.goals, goal]}))
      close()
      return
    }
    const minutes = Number(value('minutes')), date = value('date'), clock = value('time')
    const start = Date.parse(`${date}T${clock}:00+05:30`), end = start + minutes * 60000
    if (end > now + 60000) { setError('Only completed activities can be logged. Check the date, start time, and duration.'); return }
    const secondary = modal === 'activity'
    if (!secondary && active) { setError('Finish the active timer before manually logging study.'); return }
    const overlap = store.sessions.some(s => s.start && s.end && Date.parse(s.start) < end && Date.parse(s.end) > start) || !!(active && active.events[0].at < end)
    if (overlap) { setError('This interval overlaps an existing session or activity. Choose a different time to avoid double-counting.'); return }
    if (low && !reasons.length && !reasonNote.trim()) { setError(`Productivity is below ${threshold}%. Choose or write a reason before saving.`); return }
    if (!secondary && !nodeId) { setError('Pick what you worked on.'); return }
    const snap = secondary ? null : resolveSnapshot(nodeId, aimId, tagIds, graph.resolver.index)
    const record: Session = {
      id: crypto.randomUUID(), date,
      ...(snap ? {subject: snap.subject || 'General', project: snap.project, aim: snap.aim, tags: snap.tags, nodeId, ...(aimId && snap.aim ? {aimId} : {}), ...(tagIds.length ? {tagIds} : {})}
        : {subject: value('subject'), project: value('project'), aim: value('aim'), tags: value('tags').split(',').map(x => x.trim()).filter(Boolean)}),
      notes: value('notes'),
      method: secondary ? 'Secondary' : 'Manual entry', source: 'manual', gross: Math.round(minutes * 60),
      focus: secondary ? null : Math.round(minutes * 60 * productivity / 100),
      distraction: secondary ? null : Math.round(minutes * 60 * (1 - productivity / 100)),
      breaks: 0, secondary, events: [], start: new Date(start).toISOString(), end: new Date(end).toISOString(),
      ...(low ? {lowReason: {reasons, note: reasonNote.trim(), at: Date.now()}} : {}),
    }
    update(s => ({...s, sessions: [...s.sessions, record]}))
    close()
    notify('Activity saved')
  }

  return <div className="modal-backdrop" onClick={close}>
    <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onClick={e => e.stopPropagation()}>
      <div className="panel-heading"><h2 id="modal-title">{modal === 'goal' ? 'A new intention' : modal === 'manual' ? 'Log a study session' : 'Log a secondary activity'}</h2><button aria-label="Close dialog" className="icon-btn" onClick={close}><X size={19}/></button></div>
      {error && <div role="alert" className="error-banner">{error}</div>}
      <form onSubmit={submit} className="form-stack">
        {modal === 'manual' ? <div className="field"><span>What did you work on?</span>
          {nodeId && !changingNode
            ? <div className="picked"><NodePath id={nodeId}/><button type="button" className="text-button" onClick={() => setChangingNode(true)}>Change</button></div>
            : <NodePicker suggestions={top} onPick={id => { setNodeId(id); setAimId(forNode(id)?.aimId ?? aimId); setChangingNode(false) }}/>}
        </div> : <Field label={modal === 'goal' ? 'Goal name' : 'Activity'}>
          {modal === 'goal'
            ? <input autoFocus name="name" placeholder="12 hours of mathematics" required maxLength={120}/>
            : <input autoFocus name="subject" list="subjects" placeholder="Gym, book reading, meditation…" required maxLength={100}/>}
        </Field>}
        <datalist id="subjects">{subjects.map(s => <option key={s} value={s}/>)}</datalist>
        <div className="form-grid">
          <Field label="Date"><input type="date" name="date" defaultValue={today} required max={modal === 'goal' ? undefined : today}/></Field>
          {modal === 'goal'
            ? <Field label="Through"><input type="date" name="end" defaultValue={shift(today, 6)} required/></Field>
            : <Field label="Start time · IST"><input type="time" name="time" defaultValue="09:00" required/></Field>}
          <Field label={modal === 'goal' ? 'Target · hours' : 'Duration · minutes'}><input name={modal === 'goal' ? 'target' : 'minutes'} type="number" min="0.1" max={modal === 'goal' ? 10000 : 1440} step="0.1" required defaultValue={modal === 'goal' ? 12 : 30}/></Field>
          {modal === 'manual' && <Field label="Estimated productivity · %"><input type="number" name="productivity" min="0" max="100" value={productivity} onChange={e => setProductivity(Math.max(0, Math.min(100, Number(e.target.value))))} required/></Field>}
        </div>
        {low && <div className="low-reason-box">
          <p><strong>Below {threshold}% productivity.</strong> What got in the way? <small>Required</small></p>
          <ReasonChips label="Low productivity reasons" options={lowReasonOptions} selected={reasons} onToggle={r => setReasons(rs => rs.includes(r) ? rs.filter(x => x !== r) : [...rs, r])}/>
          <input aria-label="Low productivity note" placeholder="Anything else? (optional if a reason is chosen)" value={reasonNote} onChange={e => setReasonNote(e.target.value)} maxLength={500}/>
        </div>}
        {modal === 'goal' ? <>
          <Field label="Subject filter · optional"><select name="subject"><option value="">All subjects</option>{subjects.map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Aim filter · optional (e.g. an exam)"><select name="aim"><option value="">Any aim</option>{aims.map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Goal type"><select name="kind"><option value="primary">Focused study hours</option><option value="secondary">Secondary activity hours</option></select></Field>
        </> : modal === 'manual' ? <>
          <div className="field"><span>For</span><ChipPicker kind="aim" label="What this was for" selected={aimId ? [aimId] : []} quick={aimList.slice(0, 4).map(a => a.id)} onChange={ids => setAimId(ids[0])}/></div>
          <div className="field"><span>Tags</span><ChipPicker kind="tag" label="Tags" selected={tagIds} quick={[]} onChange={setTagIds}/></div>
          <Field label="Notes"><textarea name="notes" rows={3} placeholder="What did you work on?" maxLength={5000}/></Field>
        </> : <>
          <Field label="Project · optional"><input name="project" list="projects" maxLength={100}/><datalist id="projects">{projects.map(s => <option key={s}>{s}</option>)}</datalist></Field>
          <Field label="Broader aim · optional"><input name="aim" maxLength={100}/></Field>
          <Field label="Tags · comma-separated"><input name="tags" maxLength={300}/></Field>
          <Field label="Notes"><textarea name="notes" rows={3} placeholder="What did you work on?" maxLength={5000}/></Field>
        </>}
        <button className="button primary" type="submit"><Check size={17}/>Save {modal === 'goal' ? 'goal' : 'activity'}</button>
      </form>
    </section>
  </div>
}
