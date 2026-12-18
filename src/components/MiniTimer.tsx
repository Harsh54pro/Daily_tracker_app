import {useEffect} from 'react'
import {createPortal} from 'react-dom'
import {duration, totals} from '../lib/engine'
import {isSessionKind} from '../lib/graph'
import {useApp} from '../app/context'
import {timerDisplay} from './timerDisplay'
import dmSans from '../assets/fonts/dm-sans-latin-wght-normal.woff2?url'
import manrope from '../assets/fonts/manrope-latin-wght-normal.woff2?url'

const fontUrl = (u: string) => new URL(u, location.href).href
const css = () => `
@font-face{font-family:'DM Sans';font-weight:100 1000;src:url(${fontUrl(dmSans)}) format('woff2')}
@font-face{font-family:'Manrope';font-weight:200 800;src:url(${fontUrl(manrope)}) format('woff2')}
*{box-sizing:border-box;margin:0}
body{font-family:'DM Sans','Segoe UI',system-ui,sans-serif;background:#f7f8f5;color:#28382f;height:100vh;display:flex;flex-direction:column;justify-content:center;padding:14px 16px;user-select:none;border-top:4px solid var(--tone)}
html[data-theme=dark] body{background:#18201b;color:#d7e0d4}
body{--tone:#32624b}
body.distracted{--tone:#c28f3d} body.break{--tone:#5f8fb5} body.idle{--tone:#879087}
.state{display:flex;align-items:center;gap:7px;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:var(--tone);font-weight:600}
.state i{width:8px;height:8px;border-radius:50%;background:var(--tone)}
.clock{font-family:'Manrope','Segoe UI',sans-serif;font-size:44px;font-weight:600;letter-spacing:-1.5px;font-variant-numeric:tabular-nums;line-height:1.15;margin:4px 0 2px}
.meta{font-size:11px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.buttons{display:flex;gap:8px;margin-top:12px}
button{flex:1;font:inherit;font-size:13px;font-weight:600;border-radius:7px;padding:9px 10px;border:1px solid #d5ddd0;background:transparent;color:inherit;cursor:pointer}
button.primary{background:var(--tone);border-color:var(--tone);color:#fff}
button:focus-visible{outline:2px solid var(--tone);outline-offset:2px}
`

/** Always-on-top mini timer rendered into a Document Picture-in-Picture window. */
export function MiniTimer({target}: {target: Window}) {
  const {active, now, store, draft, changeState, startSession, graph} = useApp()
  const d = timerDisplay(active, now)
  const state = active?.events.at(-1)?.state
  useEffect(() => {
    const style = target.document.createElement('style')
    style.textContent = css()
    target.document.head.append(style)
    target.document.title = 'Observatory timer'
    return () => style.remove()
  }, [target])
  useEffect(() => {
    target.document.documentElement.dataset.theme = store.preferences.dark ? 'dark' : 'light'
    target.document.body.className = d.tone
  })
  const t = active ? totals(active, now) : null
  return createPortal(<>
    <div className="state" role="status"><i/>{d.label}</div>
    <div className="clock">{d.clock}</div>
    <div className="meta">{active ? `${active.subject}${active.config ? ` · cycle ${active.cycle} of ${active.config.cycles}` : ''} · ${duration(t?.distraction ?? 0)} distracted` : `${(draft.nodeId && isSessionKind(graph.resolver.index.get(draft.nodeId)?.kind) && graph.resolver.index.get(draft.nodeId)?.name) || 'Nothing picked yet'} · ${draft.mode === 'pomodoro' ? `Pomodoro ${draft.focusMinutes}/${draft.breakMinutes}` : 'Open-ended focus'}`}</div>
    <div className="buttons">
      {active ? <>
        <button className="primary" onClick={() => changeState(state === 'FOCUSING' ? 'DISTRACTED' : 'FOCUSING', state === 'SCHEDULED_BREAK' ? 'BREAK_SKIPPED' : undefined)}>{state === 'FOCUSING' ? 'Pause' : state === 'SCHEDULED_BREAK' ? 'Skip break' : 'Resume'}</button>
        <button onClick={() => changeState('COMPLETED')}>Finish</button>
      </> : <button className="primary" onClick={() => startSession()}>Start focus</button>}
    </div>
  </>, target.document.body)
}
