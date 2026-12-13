import {BookOpen, ChevronRight} from 'lucide-react'
import {hours, totals, type Session} from '../lib/engine'
import {isLowProductivity, needsLowReason, sessionProductivity} from '../lib/insights'
import {useApp} from '../app/context'

/** Clickable session list rows. Low-productivity sessions carry a visible text badge. */
export function SessionRows({records, limit = 100, showDate = false}: {records: Session[]; limit?: number; showDate?: boolean}) {
  const {setDetail, subjectColor, store} = useApp()
  const threshold = store.preferences.lowProductivity.threshold
  return <>{records.slice(0, limit).map(s => {
    const t = totals(s), color = subjectColor(s.subject), low = isLowProductivity(s, threshold), p = sessionProductivity(s)
    return <button className="session-row" key={s.id} onClick={() => setDetail(s)}>
      <span className="subject-icon" style={{background: color + '1a', color}}><BookOpen size={18}/></span>
      <span className="session-name"><strong>{s.subject}</strong><small>{s.project || s.aim || s.method}{showDate ? ` · ${s.date}` : ''}</small></span>
      {low && <span className={`low-badge${needsLowReason(s, threshold) ? ' missing' : ''}`} title={needsLowReason(s, threshold) ? 'Reason needed' : 'Below productivity threshold'}>{Math.round((p ?? 0) * 100)}%{needsLowReason(s, threshold) ? ' · reason?' : ''}</span>}
      <span className="session-tag">{s.source === 'historical' ? 'Excel' : s.method}</span>
      <span className="session-duration">{hours(s.secondary ? t.gross : t.focus ?? 0)}h<small>{s.secondary ? 'activity' : t.focus === null ? 'focus unknown' : 'focused'}</small></span>
      <ChevronRight size={16}/>
    </button>
  })}</>
}
