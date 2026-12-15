import {Play} from 'lucide-react'
import {useApp} from '../app/context'
import {useSuggestions} from '../app/useSuggestions'
import {pathText} from '../lib/graph'

/** One tap starts the top suggestions with the aim, tags and timer setup used last time. */
export function QuickStart({compact = false}: {compact?: boolean}) {
  const {startSession, graph, subjectColor} = useApp()
  const {top} = useSuggestions(compact ? 3 : 4)
  const index = graph.resolver.index
  const shown = top.filter(s => s.uses > 0)
  if (!shown.length) return null
  return <section className={`quick-start${compact ? ' compact' : ''}`} aria-label="Quick start">
    <h3>Quick start</h3>
    <div>
      {shown.map(s => { const n = index.get(s.nodeId)!, aim = s.aimId ? index.get(s.aimId)?.name : undefined
        return <button key={s.nodeId} onClick={() => startSession({nodeId: s.nodeId, aimId: s.aimId, tagIds: s.tagIds, intention: '', mode: s.mode, focusMinutes: s.focusMinutes, breakMinutes: s.breakMinutes, cycles: s.cycles})}>
          <Play size={13} fill="currentColor" style={{color: subjectColor(n.name)}}/>
          <span><strong>{n.name}</strong><small>{[aim ?? pathText(s.nodeId, index).split(' › ').slice(0, -1).join(' › '), s.mode === 'pomodoro' ? `Pomodoro ${s.focusMinutes}/${s.breakMinutes}` : 'Open-ended'].filter(Boolean).join(' · ')}</small></span>
          <em>{s.reasons[0] ?? `${s.uses}×`}</em>
        </button> })}
    </div>
  </section>
}
