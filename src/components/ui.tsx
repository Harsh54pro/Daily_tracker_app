import type {ReactNode} from 'react'
import {BookOpen} from 'lucide-react'

export function Progress({value}: {value: number}) {
  return <div className="progress"><i style={{width: `${Math.max(0, Math.min(100, value))}%`}}/></div>
}

export function Empty({title, body, action}: {title: string; body: string; action?: ReactNode}) {
  return <div className="empty"><BookOpen size={26}/><h3>{title}</h3><p>{body}</p>{action}</div>
}

export function Field({label, children}: {label: string; children: ReactNode}) {
  return <label className="field"><span>{label}</span>{children}</label>
}

export function Panel({title, meta, children, className = ''}: {title: string; meta?: ReactNode; children: ReactNode; className?: string}) {
  return <section className={`panel ${className}`}><div className="panel-heading"><h2>{title}</h2>{meta}</div>{children}</section>
}

/** Toggleable chips for choosing one or more short reasons. */
export function ReasonChips({options, selected, onToggle, label}: {options: readonly string[]; selected: string[]; onToggle: (reason: string) => void; label: string}) {
  return <div className="reason-chips" role="group" aria-label={label}>
    {options.map(reason => <button type="button" key={reason} aria-pressed={selected.includes(reason)} className={selected.includes(reason) ? 'chosen' : ''} onClick={() => onToggle(reason)}>{reason}</button>)}
  </div>
}
