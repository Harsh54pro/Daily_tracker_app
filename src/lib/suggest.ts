import {totals, type Session} from './engine'
import type {DayPlan} from './db'
import {canonical, isSessionKind, resolveSnapshot, sessionAim, sessionNode, sessionTags, type GraphNode, type Resolver, resolver as makeResolver} from './graph'

/** What to start next, with the setup used last time so one tap can start it. */
export interface Suggestion {
  nodeId: string
  score: number
  /** Short, human-readable reasons, strongest first. */
  reasons: string[]
  aimId?: string
  tagIds: string[]
  mode: 'open' | 'pomodoro'
  focusMinutes: number
  breakMinutes: number
  cycles: number
  nextStep?: string
  uses: number
}

const DAY = 86400000, IST = 5.5 * 3600000
/** Start time of a session in epoch ms. Older records without a time count as midday. */
export const startedAt = (s: Session) => s.events[0]?.at ?? (s.start ? Date.parse(s.start) : Date.parse(`${s.date}T12:00:00+05:30`))
const hourIST = (ms: number) => { const d = new Date(ms + IST); return d.getUTCHours() + d.getUTCMinutes() / 60 }
const weekdayIST = (ms: number) => new Date(ms + IST).getUTCDay()
const hourGap = (a: number, b: number) => { const d = Math.abs(a - b) % 24; return Math.min(d, 24 - d) }
const todayIST = (ms: number) => new Date(ms + IST).toISOString().slice(0, 10)

interface Acc {last: number; lastSession: Session; uses: number; recent: number; nearHour: number; sameDay: number; timed: number; aims: Map<string, number>}

/**
 * Rank tree nodes to suggest at `now`. Weights (explainable, not learned):
 * recency (half-life 3 days) · frequency over 30 days (log) · started near this hour / on this weekday ·
 * today's plan still has time for its subject · a saved "next step" · small penalty if used in the last 10 minutes.
 * Ties are broken by name so the list is stable.
 */
export function suggest(sessions: Session[], nodes: GraphNode[], now: number, plans: Record<string, DayPlan> = {}, limit = 5, r: Resolver = makeResolver(nodes)): Suggestion[] {
  const acc = new Map<string, Acc>(), hour = hourIST(now), weekday = weekdayIST(now)
  for (const s of sessions) {
    if (s.secondary) continue
    const id = sessionNode(s, r), n = canonical(id, r.index)
    // Only topics and projects are offered: older sessions recorded on a whole subject don't become suggestions.
    if (!id || !n || n.status !== 'active' || !isSessionKind(n.kind)) continue
    const at = startedAt(s), timed = !!(s.events.length || s.start)
    let a = acc.get(id)
    if (!a) acc.set(id, a = {last: 0, lastSession: s, uses: 0, recent: 0, nearHour: 0, sameDay: 0, timed: 0, aims: new Map()})
    a.uses++
    if (at > a.last) { a.last = at; a.lastSession = s }
    if (now - at <= 30 * DAY && at <= now) a.recent++
    if (timed) { a.timed++; if (hourGap(hourIST(at), hour) <= 1.5) a.nearHour++ }
    if (weekdayIST(at) === weekday) a.sameDay++
    const aim = sessionAim(s, r)
    if (aim) a.aims.set(aim, Math.max(a.aims.get(aim) ?? 0, at))
  }

  // Planned minutes left today, by subject name.
  const today = todayIST(now), left = new Map<string, number>()
  for (const item of plans[today]?.items ?? []) left.set(item.subject.toLowerCase(), (left.get(item.subject.toLowerCase()) ?? 0) + item.minutes * 60)
  for (const s of sessions) if (!s.secondary && s.date === today && left.has(s.subject.toLowerCase())) left.set(s.subject.toLowerCase(), left.get(s.subject.toLowerCase())! - (totals(s, now).focus ?? 0))

  const out: Suggestion[] = []
  for (const [id, a] of acc) {
    const ageDays = Math.max(0, now - a.last) / DAY
    // Habits count while they are current: time-of-day fit fades for nodes not used lately (half-life 14 days).
    const reliable = Math.min(1, a.uses / 3) * Math.pow(.5, ageDays / 14)
    const hourFit = a.timed ? a.nearHour / a.timed : 0, dayFit = a.sameDay / a.uses
    const subject = resolveSnapshot(id, undefined, [], r.index).subject.toLowerCase()
    const planLeft = left.get(subject) ?? 0
    const nextStep = a.lastSession.nextStep?.trim() || undefined
    const score = 3 * Math.pow(.5, ageDays / 3) + 1.5 * Math.log1p(a.recent) + 2 * hourFit * reliable + .5 * dayFit * reliable
      + (planLeft > 60 ? 2 : 0) + (nextStep ? .5 : 0) - (now - a.last < 10 * 60000 ? 1 : 0)
    const reasons: string[] = []
    if (planLeft > 60) reasons.push(`Plan: ${(planLeft / 3600).toFixed(1)}h left`)
    if (nextStep) reasons.push('Next step saved')
    if (hourFit >= .4 && a.timed >= 3) reasons.push('Usually at this hour')
    if (ageDays < 1 && todayIST(a.last) === today) reasons.push('Earlier today')
    else if (ageDays < 2) reasons.push('Yesterday')
    if (a.recent >= 5) reasons.push(`${a.recent}× in 30 days`)
    const last = a.lastSession
    out.push({
      nodeId: id, score, reasons: reasons.slice(0, 2), uses: a.uses,
      aimId: [...a.aims.entries()].sort((x, y) => y[1] - x[1])[0]?.[0],
      tagIds: sessionTags(last, r),
      mode: last.config ? 'pomodoro' : 'open',
      focusMinutes: last.config ? Math.round(last.config.focus / 60) : 25,
      breakMinutes: last.config ? Math.round(last.config.rest / 60) : 5,
      cycles: last.config?.cycles ?? 4, nextStep,
    })
  }
  if (!out.length) {
    // Cold start: the newest nodes, so a freshly built graph is still one tap away.
    return nodes.filter(n => n.status === 'active' && !n.mergedInto && isSessionKind(n.kind))
      .sort((a, b) => b.createdAt - a.createdAt || a.name.localeCompare(b.name)).slice(0, limit)
      .map(n => ({nodeId: n.id, score: 0, reasons: ['New'], tagIds: [], mode: 'open', focusMinutes: 25, breakMinutes: 5, cycles: 4, uses: 0}))
  }
  const name = (id: string) => r.index.get(id)?.name ?? ''
  return out.sort((a, b) => b.score - a.score || name(a.nodeId).localeCompare(name(b.nodeId))).slice(0, limit)
}

/** Aims ordered by most recent use, then the rest A–Z. Archived aims are left out. */
export function aimOptions(sessions: Session[], nodes: GraphNode[], r: Resolver = makeResolver(nodes)): GraphNode[] {
  const last = new Map<string, number>()
  for (const s of sessions) { const a = sessionAim(s, r); if (a) last.set(a, Math.max(last.get(a) ?? 0, startedAt(s))) }
  return nodes.filter(n => n.kind === 'aim' && n.status === 'active' && !n.mergedInto)
    .sort((a, b) => (last.get(b.id) ?? 0) - (last.get(a.id) ?? 0) || a.name.localeCompare(b.name))
}

/** Tags used most often with a node, for one-tap adding. */
export function tagsUsedWith(nodeId: string, sessions: Session[], r: Resolver, limit = 5): string[] {
  const count = new Map<string, number>()
  for (const s of sessions) if (!s.secondary && sessionNode(s, r) === nodeId) for (const t of sessionTags(s, r)) count.set(t, (count.get(t) ?? 0) + 1)
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([id]) => id)
}
