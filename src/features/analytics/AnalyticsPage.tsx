import {useState} from 'react'
import {ChevronLeft, ChevronRight} from 'lucide-react'
import {daily, duration, hours, segments, shift, totals} from '../../lib/engine'
import {isLowProductivity, lowPatterns, lowReasonText} from '../../lib/insights'
import {palette, useApp} from '../../app/context'
import {Empty, Panel, Progress} from '../../components/ui'
import {StudyChart} from '../../components/charts'

export function AnalyticsPage() {
  const {store, all, now, today, subjects, filters, go} = useApp()
  const [range, setRange] = useState('30')
  const [heatYear, setHeatYear] = useState(new Date().getFullYear())
  const [heatMonth, setHeatMonth] = useState(new Date().getMonth())
  const threshold = store.preferences.lowProductivity.threshold
  const bySubject = (s: {subject: string}) => filters.subject === 'All subjects' || s.subject === filters.subject
  const study = store.sessions.filter(s => !s.secondary && bySubject(s))
  const chartEnd = range === 'all' && study.length ? study.reduce((a, b) => b.date > a ? b.date : a, study[0].date) : today
  const chartStart = range === 'all' && study.length ? study.reduce((a, b) => b.date < a ? b.date : a, study[0].date) : shift(chartEnd, -Number(range || 30) + 1)
  const chartCount = Math.max(1, Math.round((Date.parse(chartEnd) - Date.parse(chartStart)) / 86400000) + 1)
  const chartRecords = all.filter(s => !s.secondary && bySubject(s))
  const chartData = Array.from({length: Math.min(chartCount, 1000)}, (_, i) => {
    const date = shift(chartStart, i), d = daily(chartRecords, date, now)
    return {date, focus: d.focus, gross: d.gross, ma: Array.from({length: 7}, (_, j) => daily(chartRecords, shift(date, -j), now).focus).reduce((a, b) => a + b, 0) / 7}
  })
  const records = study.filter(s => s.date >= chartStart && s.date <= chartEnd)
  const sums = records.reduce((a, s) => { const t = totals(s, now); return {gross: a.gross + t.gross, focus: a.focus + (t.focus ?? 0), distraction: a.distraction + (t.distraction ?? 0), known: a.known + (t.focus !== null ? t.gross : 0)} }, {gross: 0, focus: 0, distraction: 0, known: 0})
  const timed = records.filter(s => s.source === 'timer')
  const ds = timed.flatMap(s => segments(s)).filter(s => s.state === 'DISTRACTED')
  const reasons = Array.from(new Set(ds.map(s => s.reason ?? 'Unspecified')))
  const low = records.filter(s => isLowProductivity(s, threshold))
  const lowReasons = new Map<string, number>()
  for (const s of low) for (const r of s.lowReason?.reasons.length ? s.lowReason.reasons : [lowReasonText(s) || 'No reason recorded']) lowReasons.set(r, (lowReasons.get(r) ?? 0) + 1)

  return <>
    <div className="filter-bar">
      <select aria-label="Date range" value={range} onChange={e => setRange(e.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last year</option><option value="all">All recorded history</option></select>
      <select aria-label="Analytics subject" value={filters.subject} onChange={e => filters.setSubject(e.target.value)}><option>All subjects</option>{subjects.map(s => <option key={s}>{s}</option>)}</select>
      <span className="subtle">{chartStart} — {chartEnd}</span>
    </div>
    <div className="stats-grid">
      <div className="stat"><span>Total focused</span><strong>{hours(sums.focus)}<small>hrs</small></strong><p>Historical focus is estimated</p></div>
      <div className="stat"><span>Gross study</span><strong>{hours(sums.gross)}<small>hrs</small></strong><p>{records.length} sessions in period</p></div>
      <div className="stat"><span>Calendar-day average</span><strong>{hours(sums.focus / chartCount)}<small>hrs/day</small></strong><p>Includes zero-study days</p></div>
      <div className="stat"><span>Focus productivity</span><strong>{sums.focus + sums.distraction ? Math.round(sums.focus / (sums.focus + sums.distraction) * 100) : '—'}<small>%</small></strong><p>{sums.gross ? Math.round(sums.known / sums.gross * 100) : 0}% duration coverage</p></div>
    </div>
    <Panel title="Time, in perspective" meta={<span className="subtle">Daily hours & 7-day moving average</span>}><StudyChart data={chartData}/></Panel>
    <div className="analytics-grid">
      <Panel title="Where your time goes" meta={<span className="subtle">Focused hours by subject</span>}>
        {subjects.map((subject, i) => ({subject, i, seconds: records.filter(s => s.subject === subject).reduce((a, s) => a + (totals(s).focus ?? 0), 0)})).filter(s => s.seconds > 0).sort((a, b) => b.seconds - a.seconds).slice(0, 8).map(s =>
          <div className="allocation" key={s.subject}><div><span><i style={{background: palette[s.i % 6]}}/>{s.subject}</span><strong>{hours(s.seconds)}h</strong></div><Progress value={sums.focus ? s.seconds / sums.focus * 100 : 0}/></div>)}
        {!records.length && <Empty title="A picture will emerge" body="Your subject allocation appears as you record study time."/>}
      </Panel>
      <Panel title="Distraction patterns" meta={<span className="badge">Event-based sessions only</span>}>
        {ds.length ? <>
          <div className="mini-stats"><div><strong>{ds.length}</strong><span>interruptions</span></div><div><strong>{duration(ds.reduce((a, b) => a + b.duration, 0) / 1000 / ds.length)}</strong><span>average length</span></div></div>
          {reasons.map(r => <div className="allocation" key={r}><div><span>{r}</span><strong>{Math.round(ds.filter(s => (s.reason ?? 'Unspecified') === r).reduce((a, b) => a + b.duration, 0) / 60000)}m</strong></div></div>)}
        </> : <Empty title="Understand what pulls you away" body="Distraction reasons appear here after you pause a timed session. Historical percentages don’t reveal individual episodes."/>}
      </Panel>
      <Panel title={`Sessions below ${threshold}%`} meta={<span className="badge">{low.length} of {records.filter(s => totals(s).focus !== null).length} with known productivity</span>}>
        {low.length ? <>
          {[...lowReasons].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([r, n]) => <div className="allocation" key={r}><div><span>{r}</span><strong>{n}</strong></div><Progress value={n / low.length * 100}/></div>)}
          {lowPatterns(records, chartStart, chartEnd, threshold).map(pt => <p key={pt.text} className="pattern-note">{pt.text}</p>)}
          <button className="text-button" onClick={() => { filters.setLowOnly(true); filters.setDate(''); go('History') }}>See these sessions<ChevronRight size={14}/></button>
        </> : <Empty title="No low-productivity sessions" body={`No session in this period fell below ${threshold}% focus productivity.`}/>}
      </Panel>
    </div>
    <Panel title="Your consistency calendar" meta={<div className="calendar-controls">
      <button className="icon-btn" aria-label="Previous month" onClick={() => { if (heatMonth === 0) { setHeatMonth(11); setHeatYear(heatYear - 1) } else setHeatMonth(heatMonth - 1) }}><ChevronLeft size={17}/></button>
      <span>{new Date(heatYear, heatMonth).toLocaleDateString('en-IN', {month: 'long', year: 'numeric'})}</span>
      <button className="icon-btn" aria-label="Next month" onClick={() => { if (heatMonth === 11) { setHeatMonth(0); setHeatYear(heatYear + 1) } else setHeatMonth(heatMonth + 1) }}><ChevronRight size={17}/></button>
    </div>}>
      <div className="calendar" key={`${heatYear}-${heatMonth}`}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d}>{d}</span>)}
        {Array.from({length: (new Date(heatYear, heatMonth, 1).getDay() + 6) % 7}, (_, i) => <i key={'blank' + i}/>)}
        {Array.from({length: new Date(heatYear, heatMonth + 1, 0).getDate()}, (_, i) => {
          const date = `${heatYear}-${String(heatMonth + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`, v = daily(chartRecords, date).focus / 3600
          return <button key={i} style={{animationDelay: `${i * 14}ms`, background: v > 0 ? `color-mix(in srgb, var(--green) ${Math.min(90, 20 + v * 12)}%,var(--panel))` : undefined, color: v > 4 ? 'white' : undefined}} title={`${date} · ${v.toFixed(1)}h focus`} onClick={() => { filters.setDate(date); filters.setLowOnly(false); go('History') }}><span>{i + 1}</span><small>{v > 0 ? v.toFixed(1) + 'h' : '—'}</small></button>
        })}
      </div>
    </Panel>
  </>
}
