import {useState} from 'react'
import {Target} from 'lucide-react'
import {requiredDays, shift, totals, week, type Goal} from '../../lib/engine'
import {goalProgress} from '../../lib/planning'
import {useApp} from '../../app/context'
import {Field, Panel, Progress} from '../../components/ui'
import {AnimatedNumber} from '../../components/motion'

function GoalCard({goal}: {goal: Goal}) {
  const {all, now, today} = useApp()
  const {actual, remaining, daysLeft, expected, perDay} = goalProgress(goal, all, today, now)
  return <div className={`goal-card${remaining === 0 ? ' complete' : ''}`}>
    <div className="row"><span className="goal-icon"><Target size={19}/></span><span className="badge">{remaining === 0 ? 'Complete' : daysLeft === 0 ? 'Ended' : daysLeft === 1 ? 'Last day' : `${daysLeft} days left`}</span></div>
    <h3>{goal.name}</h3>
    <p>{goal.secondary ? 'Secondary hours' : 'Focus hours'} · {[goal.subject, goal.aim].filter(Boolean).join(' · ') || 'All subjects'} · {goal.start} → {goal.end}</p>
    <div className="goal-value"><AnimatedNumber value={actual} decimals={1}/> <small>/ {goal.target} h</small><span>{Math.round(actual / goal.target * 100)}%</span></div>
    <Progress value={actual / goal.target * 100}/>
    <p>{remaining === 0 ? 'Goal complete' : perDay === null ? `Period ended · ${remaining.toFixed(1)}h short` : `${remaining.toFixed(1)}h to go · ${perDay.toFixed(1)}h/day needed`}</p>
    {remaining > 0 && expected > actual && <small className="attention">{(expected - actual).toFixed(1)}h behind calendar pace</small>}
  </div>
}

function Simulator() {
  const {store, today} = useApp()
  const [target, setTarget] = useState(5), [pace, setPace] = useState(7)
  const ss = store.sessions.filter(s => !s.secondary)
  const first = ss.length ? ss.reduce((a, b) => a < b.date ? a : b.date, ss[0].date) : today
  const d = (Date.parse(today) - Date.parse(first)) / 86400000 + 1
  const h = ss.reduce((a, s) => a + (totals(s).focus ?? 0), 0) / 3600
  const n = ss.length ? requiredDays(h, d, target, pace) : null
  return <Panel title="The long view" meta={<span className="badge">Average goal simulator</span>}>
    <p className="subtle">How long would it take to bring your historical calendar-day average up to a new target?</p>
    <div className="simulator">
      <Field label="Desired daily average · hours"><input type="number" min="0.1" max="24" step="0.5" value={target} onChange={e => setTarget(Number(e.target.value))}/></Field>
      <Field label="Future daily study · hours"><input type="number" min="0" max="24" step="0.5" value={pace} onChange={e => setPace(Number(e.target.value))}/></Field>
      <div className="simulation-result">
        <strong>{n === null ? 'Add study data' : n === Infinity ? 'Unreachable at this pace' : n === 0 ? 'Target already reached' : `${n} calendar days`}</strong>
        <p>{n !== null && Number.isFinite(n) ? `Estimated date: ${shift(today, n)} · ${d} historical calendar days` : 'Future pace must exceed your target average.'}</p>
        <small>Focus hours · includes rest days as zero · constant future pace · historical percentages are estimates.</small>
      </div>
    </div>
  </Panel>
}

export function GoalsPage() {
  const {store, today, now, update} = useApp()
  const p = store.preferences, weekStart = week(today)
  return <>
    <div className="goal-defaults panel">
      <div><h2>Your regular rhythm</h2><p>Targets for the Today dashboard. Save a dated goal below to preserve a target for a particular period.</p></div>
      <Field label="Daily focus · hours"><input aria-label="Daily focus goal" type="number" min="0.5" max="24" step="0.5" value={p.daily} onChange={e => { const n = Number(e.target.value); if (n > 0 && n <= 24) update(s => ({...s, preferences: {...s.preferences, daily: n}})) }}/></Field>
      <Field label="Weekly focus · hours"><input aria-label="Weekly focus goal" type="number" min="1" max="168" value={p.weekly} onChange={e => { const n = Number(e.target.value); if (n > 0 && n <= 168) update(s => ({...s, preferences: {...s.preferences, weekly: n}})) }}/></Field>
    </div>
    <div className="goal-grid">
      <GoalCard goal={{id: 'daily', name: 'Today’s focus', target: p.daily, start: today, end: today, subject: '', secondary: false, createdAt: now}}/>
      <GoalCard goal={{id: 'weekly', name: 'This week’s focus', target: p.weekly, start: weekStart, end: shift(weekStart, 6), subject: '', secondary: false, createdAt: now}}/>
      {store.goals.map(g => <GoalCard key={g.id} goal={g}/>)}
    </div>
    <Simulator/>
  </>
}
