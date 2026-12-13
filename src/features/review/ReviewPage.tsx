import {useState} from 'react'
import {ChevronLeft, ChevronRight} from 'lucide-react'
import {hours, shift, week} from '../../lib/engine'
import {lowPatterns} from '../../lib/insights'
import {weekSummary} from '../../lib/planning'
import {useApp} from '../../app/context'
import {Empty, Panel, Progress} from '../../components/ui'
import {AnimatedNumber} from '../../components/motion'

const weekday = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-IN', {weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC'})

/** Monday-to-Sunday reflection: targets, best and worst day, distractions, plan vs actual, and a note. */
export function ReviewPage() {
  const {store, all, today, now, update, setModal} = useApp()
  const [start, setStart] = useState(() => week(today))
  const w = weekSummary(store, all, start, today, now)
  const p = store.preferences
  const end = shift(start, 6)
  const note = store.reviews[start]?.note ?? ''
  const max = Math.max(1, ...w.days.map(d => d.gross))
  const patterns = lowPatterns(all, start, end, p.lowProductivity.threshold, 3)
  return <>
    <div className="filter-bar">
      <button className="icon-btn" aria-label="Previous week" onClick={() => setStart(shift(start, -7))}><ChevronLeft size={18}/></button>
      <strong className="week-label">{weekday(start)} – {weekday(end)}</strong>
      <button className="icon-btn" aria-label="Next week" disabled={start >= week(today)} onClick={() => setStart(shift(start, 7))}><ChevronRight size={18}/></button>
      {start !== week(today) && <button className="text-button" onClick={() => setStart(week(today))}>This week</button>}
    </div>
    <div className="stats-grid">
      <div className="stat"><span>Focused</span><strong><AnimatedNumber value={w.focus / 3600} decimals={1}/><small>/ {p.weekly} hrs</small></strong><p>{Math.round(w.focus / 36 / p.weekly)}% of weekly target</p></div>
      <div className="stat"><span>Focus productivity</span><strong>{w.productivity === null ? '—' : <AnimatedNumber value={Math.round(w.productivity * 100)}/>}<small>%</small></strong><p>{hours(w.distraction)}h distracted · {hours(w.breaks)}h planned breaks</p></div>
      <div className="stat"><span>Active days</span><strong>{w.activeDays}<small>/ 7</small></strong><p>{w.sessions} study sessions · {hours(w.secondary)}h secondary</p></div>
      <div className="stat"><span>Below {p.lowProductivity.threshold}%</span><strong>{w.lowSessions}<small>sessions</small></strong><p>of {w.knownSessions} with known productivity</p></div>
    </div>
    <div className="analytics-grid">
      <Panel title="Day by day" meta={<span className="subtle">Focused · gross hours</span>}>
        <div className="week-bars" key={start}>
          {w.days.map(d => <div key={d.date} className={`${d.future ? 'future' : ''}${w.best?.date === d.date ? ' best' : ''}`} title={`${d.date}: ${hours(d.focus)}h focused, ${hours(d.gross)}h gross`}>
            <span className="bar"><i className="gross" style={{height: `${d.gross / max * 100}%`}}/><i className="focus" style={{height: `${d.focus / max * 100}%`}}/></span>
            <strong>{hours(d.focus)}</strong>
            <small>{new Date(`${d.date}T12:00:00Z`).toLocaleDateString('en-IN', {weekday: 'short', timeZone: 'UTC'})}</small>
          </div>)}
        </div>
        <p className="subtle">{w.best ? <>Best day: <strong>{weekday(w.best.date)}</strong> ({hours(w.best.focus)}h). </> : null}{w.worst && w.best && w.worst.date !== w.best.date ? <>Lowest: <strong>{weekday(w.worst.date)}</strong> ({hours(w.worst.focus)}h).</> : null}</p>
      </Panel>
      <Panel title="Plan versus actual" meta={<button className="text-button" onClick={() => setModal(`plan:${today}`)}>Plan today</button>}>
        {w.subjects.length ? w.subjects.slice(0, 8).map(s => <div className="allocation" key={s.subject}>
          <div><span>{s.subject}</span><strong>{hours(s.actual)}h{s.planned ? <small className="subtle"> / {hours(s.planned)}h planned</small> : null}</strong></div>
          <Progress value={s.planned ? s.actual / s.planned * 100 : 100}/>
        </div>) : <Empty title="Nothing recorded this week" body="Plan a day and record sessions to compare where your time went with where you meant it to go."/>}
        {w.planned > 0 && <p className="subtle">Planned {hours(w.planned)}h in total this week.</p>}
      </Panel>
      <Panel title="What pulled you away" meta={<span className="badge">Timer sessions</span>}>
        {w.reasons.length ? w.reasons.map(([r, sec]) => <div className="allocation" key={r}><div><span>{r}</span><strong>{Math.round(sec / 60)}m</strong></div><Progress value={sec / w.reasons[0][1] * 100}/></div>)
          : <Empty title="No recorded distractions" body="Pausing a timer records a distraction; its reason shows here."/>}
        {patterns.map(pt => <p key={pt.text} className="pattern-note">{pt.text}</p>)}
      </Panel>
      <Panel title="Your note for this week" meta={store.reviews[start] ? <span className="subtle">Saved {new Date(store.reviews[start].updatedAt).toLocaleDateString('en-IN')}</span> : null}>
        <textarea key={start} aria-label="Weekly reflection" rows={6} defaultValue={note} maxLength={4000}
          placeholder="What worked? What got in the way? One thing to change next week."
          onBlur={e => { const v = e.target.value.trim(); if (v !== note) update(s => ({...s, reviews: {...s.reviews, [start]: {note: v, updatedAt: Date.now()}}})) }}/>
        <p className="subtle">Saved when you click away.</p>
      </Panel>
    </div>
  </>
}
