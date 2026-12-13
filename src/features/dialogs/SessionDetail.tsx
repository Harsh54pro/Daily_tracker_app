import {X} from 'lucide-react'
import {duration, totals, type Session} from '../../lib/engine'
import {isLowProductivity, lowReasonText, sessionProductivity} from '../../lib/insights'
import {saveFile} from '../../lib/exporters'
import {useApp} from '../../app/context'
import {Timeline} from '../../components/charts'

export function SessionDetail({session}: {session: Session}) {
  const {store, deleteRecord, now, setDetail, notify, askReason} = useApp()
  const threshold = store.preferences.lowProductivity.threshold
  const p = sessionProductivity(session), low = isLowProductivity(session, threshold), reason = lowReasonText(session)
  const saved = store.sessions.some(s => s.id === session.id)
  const close = () => setDetail(null)
  return <div className="modal-backdrop" onClick={close}>
    <section className="modal" role="dialog" aria-modal="true" aria-label="Session details" onClick={e => e.stopPropagation()}>
      <div className="panel-heading"><h2>{session.subject}</h2><button className="icon-btn" aria-label="Close details" onClick={close}><X size={19}/></button></div>
      <p className="subtle">{session.date} · {session.method} · {session.source === 'historical' ? 'Historical estimate' : session.source === 'manual' ? 'Manually recorded estimate' : 'Event-based session'}</p>
      <div className="detail-tags">{[session.project, session.aim, ...session.tags].filter(Boolean).map((s, i) => <span key={i} className="tag">{s}</span>)}</div>
      <div className="mini-stats">
        {Object.entries(totals(session)).map(([k, v]) => <div key={k}><strong>{v === null ? 'Unknown' : duration(v)}</strong><span>{k}</span></div>)}
        {!session.secondary && <div><strong>{p === null ? 'Unknown' : `${Math.round(p * 100)}%`}</strong><span>focus productivity</span></div>}
      </div>
      {session.events.length > 0 && <Timeline session={session} now={now}/>}
      {low && <div className={`low-reason-summary${reason ? '' : ' missing'}`}>
        <strong>Below {threshold}% productivity</strong>
        <p>{reason ? <>{session.lowReason ? 'Reason' : 'Workbook distraction note'}: {reason}</> : 'No reason recorded yet.'}</p>
        {saved && <button className="text-button" onClick={() => askReason(session.id)}>{session.lowReason ? 'Edit reason' : 'Add reason'}</button>}
      </div>}
      <p className="detail-notes">{session.notes || 'No notes for this session.'}</p>
      {session.raw !== undefined && <details><summary>Original workbook values</summary><pre>{JSON.stringify(session.raw, null, 2)}</pre></details>}
      <div className="detail-actions">
        <button className="button" onClick={() => saveFile(`session-${session.id}.json`, JSON.stringify(session, null, 2))}>Export session</button>
        {saved && <button className="button danger" onClick={() => {
          if (confirm('Delete this record? The deletion also applies when you merge backups from your other devices.')) {
            deleteRecord(session.id)
            close()
            notify('Record deleted')
          }
        }}>Delete record</button>}
      </div>
    </section>
  </div>
}
