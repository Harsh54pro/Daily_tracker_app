import {useState} from 'react'
import {Check, X} from 'lucide-react'
import {duration, totals, type Session} from '../../lib/engine'
import {lowReasonOptions, sessionProductivity} from '../../lib/insights'
import {useApp} from '../../app/context'
import {ReasonChips} from '../../components/ui'

/**
 * Asks why a completed session fell below the productivity threshold.
 * "Later" keeps the session flagged; Today keeps reminding until a reason exists.
 */
export function LowReasonDialog({session, onClose}: {session: Session; onClose: () => void}) {
  const {store, update, notify} = useApp()
  const [reasons, setReasons] = useState<string[]>(session.lowReason?.reasons ?? [])
  const [note, setNote] = useState(session.lowReason?.note ?? '')
  const t = totals(session), p = sessionProductivity(session)
  const threshold = store.preferences.lowProductivity.threshold
  const canSave = reasons.length > 0 || note.trim().length > 0
  function save() {
    if (!canSave) return
    update(s => ({...s, sessions: s.sessions.map(x => x.id === session.id ? {...x, lowReason: {reasons, note: note.trim(), at: Date.now()}} : x)}))
    notify('Reason saved')
    onClose()
  }
  return <div className="modal-backdrop" onClick={onClose}>
    <section className="modal" role="dialog" aria-modal="true" aria-labelledby="reason-title" onClick={e => e.stopPropagation()}>
      <div className="panel-heading"><h2 id="reason-title">Why was this session less productive?</h2><button className="icon-btn" aria-label="Close" onClick={onClose}><X size={19}/></button></div>
      <p className="subtle">{session.subject} · {session.date} · {session.method}</p>
      <div className="mini-stats">
        <div><strong>{p === null ? '—' : `${Math.round(p * 100)}%`}</strong><span>focus productivity · target {threshold}%+</span></div>
        <div><strong>{duration(t.focus ?? 0)}</strong><span>focused</span></div>
        <div><strong>{duration(t.distraction ?? 0)}</strong><span>distracted</span></div>
      </div>
      <div className="low-reason-box">
        <p>Choose one or more reasons, add a note, or both.</p>
        <ReasonChips label="Low productivity reasons" options={lowReasonOptions} selected={reasons} onToggle={r => setReasons(rs => rs.includes(r) ? rs.filter(x => x !== r) : [...rs, r])}/>
        <textarea aria-label="Low productivity note" rows={3} placeholder="What would help next time?" value={note} onChange={e => setNote(e.target.value)} maxLength={500}/>
      </div>
      <div className="detail-actions">
        <button className="button" onClick={onClose}>Later</button>
        <button className="button primary" disabled={!canSave} onClick={save}><Check size={17}/>Save reason</button>
      </div>
    </section>
  </div>
}
