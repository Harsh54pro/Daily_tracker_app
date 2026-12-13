import {duration, hours, segments, type Session} from '../lib/engine'

/** Proportional focus / distraction / break bar. Tap a segment to inspect it. */
export function Timeline({session, now}: {session: Session; now: number}) {
  const ss = segments(session, now)
  return <>
    <div className="timeline">
      {ss.map((s, i) => <button key={i} style={{flex: Math.max(1, s.duration)}} className={s.state.toLowerCase()}
        title={`${s.state} · ${duration(s.duration / 1000)} · ${new Date(s.at).toLocaleTimeString()} → ${new Date(s.end).toLocaleTimeString()}${s.reason ? ' · ' + s.reason : ''}`}
        aria-label={`${s.state} segment ${i + 1}: ${duration(s.duration / 1000)}`}
        onClick={() => alert(`${s.state.replace('_', ' ')}\n${new Date(s.at).toLocaleString()} – ${new Date(s.end).toLocaleString()}\n${duration(s.duration / 1000)}${s.reason ? '\nReason: ' + s.reason : ''}`)}/>)}
    </div>
    <div className="legend"><span><i/>Focus</span><span><i className="amber"/>Distraction</span><span><i className="blue"/>Scheduled break</span></div>
  </>
}

export interface StudyPoint {date: string; focus: number; gross: number; ma: number}

/** Daily gross and focused bars with a 7-day moving-average line. Values are seconds. */
export function StudyChart({data}: {data: StudyPoint[]}) {
  const width = 760, height = 200, top = 15, bottom = 170
  const max = Math.max(2, ...data.map(x => x.gross / 3600))
  const step = (width - 48) / data.length
  const y = (v: number) => bottom - (v / 3600 / max) * (bottom - top)
  return <div className="study-chart">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Daily focused and gross study hours with seven-day moving average">
      {[0, .25, .5, .75, 1].map(v => <g key={v}><line x1="40" x2={width} y1={bottom - v * (bottom - top)} y2={bottom - v * (bottom - top)} stroke="var(--line)" strokeDasharray="3 5"/><text x="0" y={bottom - v * (bottom - top) + 4}>{(v * max).toFixed(1)}h</text></g>)}
      {data.map((d, i) => <g key={d.date}>
        <title>{d.date}: {hours(d.focus)}h focus / {hours(d.gross)}h gross; MA7 {hours(d.ma)}h</title>
        <rect className="bar-grow" style={{animationDelay: `${Math.min(i, 40) * 18}ms`}} x={44 + i * step} y={y(d.gross)} width={Math.max(2, step * .55)} height={bottom - y(d.gross)} rx="3" fill="var(--chart-pale)"/>
        <rect className="bar-grow" style={{animationDelay: `${Math.min(i, 40) * 18 + 90}ms`}} x={44 + i * step} y={y(d.focus)} width={Math.max(2, step * .55)} height={bottom - y(d.focus)} rx="3" fill="#4b8064"/>
        {(i % Math.ceil(data.length / 7) === 0 || i === data.length - 1) && <text textAnchor="middle" x={44 + i * step + step * .25} y="194">{new Date(d.date + 'T12:00:00').toLocaleDateString('en-IN', {day: 'numeric', month: 'short'})}</text>}
      </g>)}
      <polyline className="line-draw" points={data.map((d, i) => `${44 + i * step + step * .25},${y(d.ma)}`).join(' ')} fill="none" stroke="#b68b47" strokeWidth="2" strokeDasharray="5 4"/>
    </svg>
    <div className="legend"><span><i/>Focused time</span><span><i className="pale"/>Gross time</span><span><i className="gold"/>7-day average</span></div>
  </div>
}
