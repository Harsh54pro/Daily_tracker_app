import {useState} from 'react'
import {Check, Copy, Plus, Trash2, X} from 'lucide-react'
import {shift} from '../../lib/engine'
import {useApp} from '../../app/context'

/** Plan focused time per subject for one day. Used for plan-vs-actual on Today and in the weekly review. */
export function PlanDialog({date}: {date: string}) {
  const {store, update, subjects, setModal, notify, today} = useApp()
  const existing = store.plans[date]?.items
  const [items, setItems] = useState(existing?.length ? existing.map(i => ({subject: i.subject, hours: i.minutes / 60})) : [{subject: subjects[0] ?? '', hours: 2}])
  const previous = store.plans[shift(date, -1)]?.items
  const total = items.reduce((a, i) => a + (Number.isFinite(i.hours) ? i.hours : 0), 0)
  const close = () => setModal(null)
  const set = (i: number, patch: Partial<{subject: string; hours: number}>) => setItems(list => list.map((x, j) => j === i ? {...x, ...patch} : x))
  function save() {
    const clean = items.filter(i => i.subject && i.hours > 0).map(i => ({subject: i.subject, minutes: Math.round(i.hours * 60)}))
    update(s => {
      const plans = {...s.plans}
      if (clean.length) plans[date] = {items: clean, updatedAt: Date.now()}
      else plans[date] = {items: [], updatedAt: Date.now()}
      return {...s, plans}
    })
    notify(clean.length ? 'Plan saved' : 'Plan cleared')
    close()
  }
  const label = date === today ? 'today' : date === shift(today, 1) ? 'tomorrow' : date
  return <div className="modal-backdrop" onClick={close}>
    <section className="modal" role="dialog" aria-modal="true" aria-labelledby="plan-title" onClick={e => e.stopPropagation()}>
      <div className="panel-heading"><h2 id="plan-title">Plan for {label}</h2><button className="icon-btn" aria-label="Close" onClick={close}><X size={19}/></button></div>
      <p className="subtle">Focused hours you intend to spend on each subject. Compared against what you actually record.</p>
      <div className="plan-rows">
        {items.map((item, i) => <div className="plan-row" key={i}>
          <select aria-label={`Subject ${i + 1}`} value={item.subject} onChange={e => set(i, {subject: e.target.value})}>
            {[...new Set([item.subject, ...subjects])].filter(Boolean).map(s => <option key={s}>{s}</option>)}
          </select>
          <input aria-label={`Hours ${i + 1}`} type="number" min="0.25" max="16" step="0.25" value={item.hours} onChange={e => set(i, {hours: Number(e.target.value)})}/>
          <span className="subtle">h</span>
          <button className="icon-btn" aria-label={`Remove ${item.subject}`} onClick={() => setItems(list => list.filter((_, j) => j !== i))}><Trash2 size={16}/></button>
        </div>)}
      </div>
      <div className="plan-tools">
        <button className="text-button" onClick={() => setItems(list => [...list, {subject: subjects.find(s => !list.some(i => i.subject === s)) ?? subjects[0] ?? '', hours: 1}])}><Plus size={14}/>Add subject</button>
        {previous?.length ? <button className="text-button" onClick={() => setItems(previous.map(i => ({subject: i.subject, hours: i.minutes / 60})))}><Copy size={14}/>Copy previous day</button> : null}
        <span className="subtle">Total {total.toFixed(2).replace(/\.?0+$/, '')} h · daily target {store.preferences.daily} h</span>
      </div>
      <div className="detail-actions">
        <button className="button" onClick={close}>Cancel</button>
        <button className="button primary" onClick={save}><Check size={17}/>Save plan</button>
      </div>
    </section>
  </div>
}
