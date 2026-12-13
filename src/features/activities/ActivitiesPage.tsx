import {Plus} from 'lucide-react'
import {daily, hours} from '../../lib/engine'
import {useApp} from '../../app/context'
import {Empty, Panel} from '../../components/ui'
import {SessionRows} from '../../components/SessionRows'

export function ActivitiesPage() {
  const {store, all, today, now, setModal} = useApp()
  const activities = store.sessions.filter(s => s.secondary)
  return <>
    <div className="stats-grid compact">
      <div className="stat"><span>Secondary time today</span><strong>{hours(daily(all, today, now).secondary)}<small>hrs</small></strong></div>
      <div className="stat"><span>Activities recorded</span><strong>{activities.length}</strong></div>
      <div className="stat"><span>Lifetime secondary time</span><strong>{hours(activities.reduce((a, b) => a + (b.gross ?? 0), 0))}<small>hrs</small></strong></div>
    </div>
    <Panel title="Reading, movement, curiosity" meta={<span className="badge">Tracked separately from study</span>}>
      {activities.length
        ? <SessionRows records={[...activities].sort((a, b) => b.date.localeCompare(a.date))} limit={150} showDate/>
        : <Empty title="There’s more to a productive day" body="Log a workout, a chapter, a paper, or time spent learning something new." action={<button className="button primary" onClick={() => setModal('activity')}><Plus size={16}/>Log your first activity</button>}/>}
    </Panel>
  </>
}
