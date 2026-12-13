import {Plus, Search} from 'lucide-react'
import {isLowProductivity} from '../../lib/insights'
import {useApp} from '../../app/context'
import {Empty, Panel} from '../../components/ui'
import {SessionRows} from '../../components/SessionRows'

export function HistoryPage() {
  const {store, subjects, filters, setModal, go, importData, setImportPreview} = useApp()
  const threshold = store.preferences.lowProductivity.threshold
  const q = filters.search.toLowerCase()
  const filtered = store.sessions.filter(s => !s.secondary
    && (filters.subject === 'All subjects' || s.subject === filters.subject)
    && (!filters.date || s.date === filters.date)
    && (!filters.lowOnly || isLowProductivity(s, threshold))
    && (!q || `${s.subject} ${s.project} ${s.aim} ${s.tags.join(' ')} ${s.notes} ${s.lowReason?.reasons.join(' ') ?? ''} ${s.lowReason?.note ?? ''}`.toLowerCase().includes(q)))
  return <>
    <div className="filter-bar">
      <div className="search-box"><Search size={16}/><input aria-label="Search sessions" placeholder="Search subjects, projects, notes…" value={filters.search} onChange={e => filters.setSearch(e.target.value)}/></div>
      <select aria-label="Filter subject" value={filters.subject} onChange={e => filters.setSubject(e.target.value)}><option>All subjects</option>{subjects.map(s => <option key={s}>{s}</option>)}</select>
      <input type="date" aria-label="Filter date" value={filters.date} onChange={e => filters.setDate(e.target.value)}/>
      {filters.date && <button className="text-button" onClick={() => filters.setDate('')}>Clear date</button>}
      <label className="check-filter"><input type="checkbox" checked={filters.lowOnly} onChange={e => filters.setLowOnly(e.target.checked)}/>Below {threshold}% only</label>
      <button className="button" onClick={() => setModal('manual')}><Plus size={16}/>Log study</button>
    </div>
    <Panel title={`${filtered.length.toLocaleString()} study sessions`} meta={<span className="subtle">Newest first · click to inspect</span>}>
      {filtered.length
        ? <SessionRows records={[...filtered].sort((a, b) => b.date.localeCompare(a.date))} limit={200} showDate/>
        : <Empty title="No sessions here yet" body="Finish a timer, log a session, or import your workbook." action={<button className="button" onClick={() => { go('Settings'); if (importData) setImportPreview(true) }}>Import workbook</button>}/>}
    </Panel>
    {filtered.length > 200 && <p className="subtle">Showing the 200 newest results. Narrow your search or date filter to see older sessions.</p>}
  </>
}
