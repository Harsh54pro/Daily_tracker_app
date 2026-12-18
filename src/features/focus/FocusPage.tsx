import {useState} from 'react'
import {BookOpen, CornerDownRight, PictureInPicture2, Pause, Play, ShieldCheck, Square, Target} from 'lucide-react'
import {duration, totals} from '../../lib/engine'
import {timerDisplay} from '../../components/timerDisplay'
import {ChipPicker, NodePath, NodePicker} from '../../components/NodePicker'
import {useSuggestions} from '../../app/useSuggestions'
import {tagsUsedWith, type Suggestion} from '../../lib/suggest'
import {canonical, isSessionKind} from '../../lib/graph'
import {useApp} from '../../app/context'
import {Field, Panel} from '../../components/ui'
import {Timeline} from '../../components/charts'

const distractionReasons = ['Phone', 'Social media', 'YouTube', 'Unrelated browsing', 'Conversation', 'Overthinking', 'Fatigue', 'Food', 'Environment', 'Other']

export function FocusPage() {
  const {active, now, ready, draft, setDraft, store, graph, update, startSession, changeState, mini} = useApp()
  const {top, forNode, aims} = useSuggestions()
  const [changing, setChanging] = useState(false)
  // Only a topic or project counts as picked; a field or subject left over from before must be replaced.
  const pickedNode = draft.nodeId ? canonical(draft.nodeId, graph.resolver.index) : undefined
  const picked = pickedNode && isSessionKind(pickedNode.kind) && pickedNode.status === 'active' ? pickedNode : undefined
  const lastNext = picked ? forNode(picked.id)?.nextStep : undefined
  /** Select a node; a suggestion brings the aim, tags and timer setup used last time. */
  function choose(id: string, s?: Suggestion) {
    const d = s ?? forNode(id)
    setDraft({nodeId: id, aimId: d?.aimId, tagIds: s ? s.tagIds : [], ...(s ? {mode: s.mode, focusMinutes: s.focusMinutes, breakMinutes: s.breakMinutes, cycles: s.cycles} : {})})
    setChanging(false)
  }
  const state = active?.events.at(-1)?.state
  const at = active ? totals(active, now) : null
  const mode = active ? (active.config ? 'pomodoro' : 'open') : draft.mode
  const display = timerDisplay(active, now)
  const clock = active ? display.clock : draft.mode === 'pomodoro' ? duration(draft.focusMinutes * 60) : '00:00:00'
  const arc = display.progress * 798

  return <div className="focus-layout">
    <section className={`panel timer-panel ${state === 'DISTRACTED' ? 'is-distracted' : state === 'SCHEDULED_BREAK' ? 'is-break' : active ? 'is-focusing' : ''}`}>
      <div className="mode-switch">
        <button disabled={!!active} className={mode === 'open' ? 'on' : ''} onClick={() => setDraft({mode: 'open'})}>Open-ended focus</button>
        <button disabled={!!active} className={mode === 'pomodoro' ? 'on' : ''} onClick={() => setDraft({mode: 'pomodoro'})}>Pomodoro</button>
      </div>
      <div className="timer-state" key={state ?? 'idle'}><span className={active ? 'live-dot' : ''}/>{state === 'DISTRACTED' ? 'DISTRACTION · COUNTDOWN PAUSED' : state === 'SCHEDULED_BREAK' ? 'SCHEDULED BREAK' : active ? 'FOCUS IN PROGRESS' : 'READY WHEN YOU ARE'}</div>
      <div className="timer-face">
        <svg viewBox="0 0 280 280" aria-hidden="true"><circle cx="140" cy="140" r="127"/><circle className="timer-arc" cx="140" cy="140" r="127" strokeDasharray={`${arc} 798`}/></svg>
        <div><strong>{clock}</strong><span>{active ? active.subject : picked?.name ?? 'Pick what you’re working on'}</span><small>{active?.config ? `Cycle ${active.cycle} of ${active.config.cycles}` : active ? 'Time spent focused' : 'A little space to concentrate'}</small></div>
      </div>
      <div className="timer-buttons">
        {!active
          ? <button className="button primary large" onClick={() => startSession()} disabled={!ready || !picked} title={picked ? undefined : 'Pick what you’re working on first'}><Play size={19} fill="currentColor"/>Start session</button>
          : <>
            <button className="button primary large" onClick={() => changeState(state === 'FOCUSING' ? 'DISTRACTED' : 'FOCUSING', state === 'SCHEDULED_BREAK' ? 'BREAK_SKIPPED' : undefined)}>
              {state === 'FOCUSING' ? <Pause size={19}/> : <Play size={19}/>}{state === 'FOCUSING' ? 'Pause focus' : state === 'SCHEDULED_BREAK' ? 'Skip break' : 'Resume focus'}
            </button>
            <button className="button large" onClick={() => changeState('COMPLETED')}><Square size={16}/>Finish</button>
          </>}
      </div>
      {active && <>
        <div className="timer-totals">
          <div><strong>{duration(at?.focus ?? 0)}</strong><span>Focused</span></div>
          <div><strong>{duration(at?.distraction ?? 0)}</strong><span>Distracted</span></div>
          <div><strong>{duration(at?.breaks ?? 0)}</strong><span>Planned rest</span></div>
        </div>
        {state === 'DISTRACTED' && <div className="reasons">
          <p>What pulled you away? <small>Optional</small></p>
          {distractionReasons.map(reason => <button key={reason} className={active.events.at(-1)?.reason === reason ? 'chosen' : ''}
            onClick={() => update(s => ({...s, active: s.active ? {...s.active, events: s.active.events.map((e, i) => i === s.active!.events.length - 1 ? {...e, reason} : e)} : null}))}>{reason}</button>)}
        </div>}
        {state === 'SCHEDULED_BREAK' && <button className="text-button" onClick={() => changeState('DISTRACTED', 'BREAK_EXTENDED')}>Extend as an unscheduled break</button>}
        <div className="timer-timeline"><div className="row"><h3>Live session timeline</h3><small>{duration(at?.gross ?? 0)} elapsed</small></div><Timeline session={active} now={now}/></div>
      </>}
      {mini.supported && <button className="text-button mini-toggle" onClick={mini.toggle}><PictureInPicture2 size={15}/>{mini.open ? 'Close mini timer' : 'Pop out mini timer'}</button>}
      <p className="timer-help"><ShieldCheck size={14}/>Timestamp-based. Safe to refresh. <kbd>Space</kbd> pause/resume · <kbd>Shift</kbd>+<kbd>F</kbd> finish</p>
    </section>
    <div>
      {active ? <Panel title="Session details">
        <div className="form-stack">
          <div className="picked"><NodePath id={active.nodeId} fallback={active.subject}/></div>
          {(active.aim || active.tags.length > 0) && <div className="detail-tags">{[active.aim, ...active.tags.map(t => '#' + t)].filter(Boolean).map((t, i) => <span key={i} className="tag">{t}</span>)}</div>}
          {active.intention && <p className="intention-line"><Target size={14}/>{active.intention}</p>}
          <Field label="Notes"><textarea rows={4} placeholder="What are you working on, what did you find?" value={active.notes} onChange={e => update(s => ({...s, active: s.active ? {...s.active, notes: e.target.value} : null}))}/></Field>
          <Field label="Next time, start with… · optional"><input maxLength={200} placeholder="e.g. Finish the practice set from Q14" value={active.nextStep ?? ''} onChange={e => update(s => ({...s, active: s.active ? {...s.active, nextStep: e.target.value} : null}))}/></Field>
        </div>
      </Panel> : <Panel title="What are you working on?" className="start-panel">
        {picked && !changing ? <div className="form-stack">
          <div className="picked">
            <NodePath id={picked.id}/>
            <button type="button" className="text-button" onClick={() => setChanging(true)}>Change</button>
          </div>
          {lastNext && <p className="next-step-note"><CornerDownRight size={14}/>Last time you planned: <strong>{lastNext}</strong></p>}
          <div className="field"><span>For</span><ChipPicker kind="aim" label="What this is for" selected={draft.aimId ? [draft.aimId] : []} quick={aims.slice(0, 4).map(a => a.id)} onChange={ids => setDraft({aimId: ids[0]})}/></div>
          <details className="more-details" open={draft.tagIds.length > 0 || !!draft.intention}>
            <summary>Tags and intention</summary>
            <div className="form-stack">
              <div className="field"><span>Tags</span><ChipPicker kind="tag" label="Tags" selected={draft.tagIds} quick={tagsUsedWith(picked.id, store.sessions, graph.resolver)} onChange={ids => setDraft({tagIds: ids})}/></div>
              <Field label="What exactly will you finish? · optional"><input maxLength={200} placeholder="One line, e.g. Chapter 3 practice questions" value={draft.intention} onChange={e => setDraft({intention: e.target.value})}/></Field>
            </div>
          </details>
        </div> : <NodePicker autoFocus={changing} suggestions={top} onPick={choose}/>}
        {picked && changing && <button type="button" className="text-button picker-cancel" onClick={() => setChanging(false)}>Keep {picked.name}</button>}
        {mode === 'pomodoro' && <div className="form-stack pomodoro-settings">
          <div className="presets">{[[25, 5], [50, 10], [90, 15]].map(([f, b]) => <button key={f} className={draft.focusMinutes === f && draft.breakMinutes === b ? 'chosen' : ''} onClick={() => setDraft({focusMinutes: f, breakMinutes: b})}>{f} / {b}</button>)}</div>
          <div className="form-grid">
            <Field label="Focus · minutes"><input type="number" min="1" max="180" value={draft.focusMinutes} onChange={e => setDraft({focusMinutes: Math.max(1, Math.min(180, Number(e.target.value)))})}/></Field>
            <Field label="Break · minutes"><input type="number" min="1" max="60" value={draft.breakMinutes} onChange={e => setDraft({breakMinutes: Math.max(1, Math.min(60, Number(e.target.value)))})}/></Field>
            <Field label="Cycles"><input type="number" min="1" max="12" value={draft.cycles} onChange={e => setDraft({cycles: Math.max(1, Math.min(12, Number(e.target.value)))})}/></Field>
          </div>
        </div>}
      </Panel>}
      <div className="quiet-note"><BookOpen size={18}/><p>Pausing records a distraction immediately. Planned Pomodoro breaks stay separate. Focus countdowns freeze during distractions. Sessions finishing below your productivity threshold ask for a short reason.</p></div>
    </div>
  </div>
}
