import {Play} from 'lucide-react'
import {topCombos} from '../lib/quickstart'
import {useApp} from '../app/context'

/** One-tap start buttons for the most frequent recent session setups. */
export function QuickStart({compact = false}: {compact?: boolean}) {
  const {store, today, startSession, subjectColor} = useApp()
  const combos = topCombos(store.sessions, today, compact ? 3 : 4)
  if (!combos.length) return null
  return <section className={`quick-start${compact ? ' compact' : ''}`} aria-label="Quick start">
    <h3>Quick start</h3>
    <div>
      {combos.map(c => <button key={[c.subject, c.project, c.aim, c.mode, c.focusMinutes].join('|')} onClick={() => startSession({subject: c.subject, project: c.project, aim: c.aim, tags: '', notes: '', mode: c.mode, focusMinutes: c.focusMinutes, breakMinutes: c.breakMinutes, cycles: c.cycles})}>
        <Play size={13} fill="currentColor" style={{color: subjectColor(c.subject)}}/>
        <span><strong>{c.subject}</strong><small>{[c.project || c.aim, c.mode === 'pomodoro' ? `Pomodoro ${c.focusMinutes}/${c.breakMinutes}` : 'Open-ended'].filter(Boolean).join(' · ')}</small></span>
        <em>{c.count}×</em>
      </button>)}
    </div>
  </section>
}
