import {BookOpen, PictureInPicture2, Pause, Play, ShieldCheck, Square} from 'lucide-react'
import {duration, totals} from '../../lib/engine'
import {timerDisplay} from '../../components/timerDisplay'
import {QuickStart} from '../../components/QuickStart'
import {useApp} from '../../app/context'
import {Field, Panel} from '../../components/ui'
import {Timeline} from '../../components/charts'

const distractionReasons = ['Phone', 'Social media', 'YouTube', 'Unrelated browsing', 'Conversation', 'Overthinking', 'Fatigue', 'Food', 'Environment', 'Other']

export function FocusPage() {
  const {active, now, ready, draft, setDraft, subjects, projects, aims, update, startSession, changeState, mini} = useApp()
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
        <div><strong>{clock}</strong><span>{active ? active.subject : draft.subject}</span><small>{active?.config ? `Cycle ${active.cycle} of ${active.config.cycles}` : active ? 'Time spent focused' : 'A little space to concentrate'}</small></div>
      </div>
      <div className="timer-buttons">
        {!active
          ? <button className="button primary large" onClick={() => startSession()} disabled={!ready}><Play size={19} fill="currentColor"/>Start session</button>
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
      {!active && <QuickStart/>}
      <Panel title={active ? 'Session details' : 'Set your focus'}>
        <div className="form-stack">
          <Field label="Subject"><select value={active?.subject ?? draft.subject} disabled={!!active} onChange={e => setDraft({subject: e.target.value})}>{subjects.map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Project"><select value={active?.project ?? draft.project} disabled={!!active} onChange={e => setDraft({project: e.target.value})}><option value="">No project</option>{projects.map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Broader aim"><select value={active?.aim ?? draft.aim} disabled={!!active} onChange={e => setDraft({aim: e.target.value})}><option value="">No aim</option>{aims.map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Tags · separated by commas"><input value={active?.tags.join(', ') ?? draft.tags} disabled={!!active} onChange={e => setDraft({tags: e.target.value})} placeholder="Python, implementation, research"/></Field>
          {mode === 'pomodoro' && !active && <>
            <div className="presets">{[[25, 5], [50, 10], [90, 15]].map(([f, b]) => <button key={f} className={draft.focusMinutes === f && draft.breakMinutes === b ? 'chosen' : ''} onClick={() => setDraft({focusMinutes: f, breakMinutes: b})}>{f} / {b}</button>)}</div>
            <div className="form-grid">
              <Field label="Focus · minutes"><input type="number" min="1" max="180" value={draft.focusMinutes} onChange={e => setDraft({focusMinutes: Math.max(1, Math.min(180, Number(e.target.value)))})}/></Field>
              <Field label="Break · minutes"><input type="number" min="1" max="60" value={draft.breakMinutes} onChange={e => setDraft({breakMinutes: Math.max(1, Math.min(60, Number(e.target.value)))})}/></Field>
              <Field label="Cycles"><input type="number" min="1" max="12" value={draft.cycles} onChange={e => setDraft({cycles: Math.max(1, Math.min(12, Number(e.target.value)))})}/></Field>
            </div>
          </>}
          <Field label="Session notes"><textarea rows={4} placeholder="What are you working toward?" value={active?.notes ?? draft.notes} onChange={e => active ? update(s => ({...s, active: s.active ? {...s.active, notes: e.target.value} : null})) : setDraft({notes: e.target.value})}/></Field>
        </div>
      </Panel>
      <div className="quiet-note"><BookOpen size={18}/><p>Pausing records a distraction immediately. Planned Pomodoro breaks stay separate. Focus countdowns freeze during distractions. Sessions finishing below your productivity threshold ask for a short reason.</p></div>
    </div>
  </div>
}
