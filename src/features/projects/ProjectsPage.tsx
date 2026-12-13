import {Plus} from 'lucide-react'
import {hours, totals} from '../../lib/engine'
import {palette, useApp} from '../../app/context'
import {Panel} from '../../components/ui'

const kinds = ['subjects', 'projects', 'aims'] as const

export function ProjectsPage() {
  const {store, update, filters, go} = useApp()
  const p = store.preferences
  const tags = Array.from(new Set(store.sessions.flatMap(s => s.tags)))
  return <>
    <div className="category-grid">
      {kinds.map(kind => <Panel key={kind} title={kind === 'aims' ? 'Broader aims' : kind.charAt(0).toUpperCase() + kind.slice(1)} meta={<span className="badge">{p[kind].length}</span>}>
        <div className="category-list">
          {p[kind].map((name, i) => <div key={name}>
            <span className="category-mark" style={{background: palette[i % 6]}}/><strong>{name}</strong>
            <small>{hours(store.sessions.filter(s => kind === 'subjects' ? s.subject === name : kind === 'projects' ? s.project === name : s.aim === name).reduce((a, s) => a + (totals(s).focus ?? 0), 0))}h</small>
          </div>)}
        </div>
        <form className="inline-form" onSubmit={e => {
          e.preventDefault()
          const name = String(new FormData(e.currentTarget).get('name') ?? '').trim()
          if (name && !p[kind].includes(name)) { update(s => ({...s, preferences: {...s.preferences, [kind]: [...s.preferences[kind], name]}})); e.currentTarget.reset() }
        }}>
          <input name="name" aria-label={`New ${kind}`} placeholder={`Add ${kind === 'aims' ? 'an aim' : kind === 'subjects' ? 'a subject' : 'a project'}…`} required maxLength={100}/>
          <button className="button" aria-label={`Add ${kind}`}><Plus size={17}/></button>
        </form>
      </Panel>)}
    </div>
    <Panel title="Your tag collection">
      <div className="tag-cloud">
        {tags.map(t => <button className="tag" key={t} onClick={() => { filters.setSearch(t); go('History') }}>#{t}</button>)}
        {!tags.length && <p className="subtle">Add comma-separated tags when starting a session. Your collection grows here.</p>}
      </div>
    </Panel>
  </>
}
