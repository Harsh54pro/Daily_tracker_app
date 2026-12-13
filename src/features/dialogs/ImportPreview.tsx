import {Check, X} from 'lucide-react'
import {saveFile} from '../../lib/exporters'
import {useApp, type ImportData} from '../../app/context'
import {SessionRows} from '../../components/SessionRows'

export function ImportPreview({data}: {data: ImportData}) {
  const {update, setImportPreview, notify} = useApp()
  const close = () => setImportPreview(false)
  function importHistory() {
    update(s => { const ids = new Set(s.sessions.map(r => r.id)); return {...s, sessions: [...s.sessions, ...data.records.filter(r => !ids.has(r.id))], importedAt: Date.now()} })
    close()
    notify('Workbook history imported. Repeat imports will not duplicate records.')
  }
  return <div className="modal-backdrop" onClick={close}>
    <section className="modal import-modal" role="dialog" aria-modal="true" aria-label="Workbook import preview" onClick={e => e.stopPropagation()}>
      <div className="panel-heading"><h2>Your workbook, carefully preserved.</h2><button className="icon-btn" aria-label="Close import preview" onClick={close}><X size={19}/></button></div>
      <p>{data.summary.firstDate} — {data.summary.lastDate}</p>
      <div className="mini-stats">
        <div><strong>{data.summary.studyRecords}</strong><span>study sessions</span></div>
        <div><strong>{data.summary.grossHours.toFixed(2)}h</strong><span>gross study</span></div>
        <div><strong>{data.summary.activities}</strong><span>activities · {data.summary.secondaryHours.toFixed(2)}h</span></div>
      </div>
      <p className="subtle">Invalid and implausibly dated rows are quarantined. Possible duplicates are retained and flagged. Pivot-table totals are not imported as sessions. Existing IDs are skipped on repeat imports.</p>
      <details open><summary>{data.issues.length} data-quality findings</summary><pre>{JSON.stringify(data.issues, null, 2)}</pre></details>
      <div className="preview-rows"><SessionRows records={data.records.slice(0, 3)}/></div>
      <div className="detail-actions">
        <button className="button" onClick={() => saveFile('workbook-import-report.json', JSON.stringify(data, null, 2))}>Download full report</button>
        <button className="button primary" onClick={importHistory}><Check size={17}/>Import valid records</button>
      </div>
    </section>
  </div>
}
