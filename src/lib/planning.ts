import {daily, segments, shift, type Goal, type Session} from './engine'
import {isLowProductivity, sessionProductivity} from './insights'
import type {DayPlan, Store} from './db'

const dayCount = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1

/** Focused seconds on one subject for one local date (cross-midnight sessions split correctly). */
export const subjectFocus = (all: Session[], subject: string, date: string, now?: number) =>
  daily(all.filter(s => s.subject === subject && !s.secondary), date, now).focus

export interface PlanRow {subject: string; plannedMinutes: number; actualSeconds: number}

/** Planned versus actual focused time for each subject in a day plan. */
export function planProgress(all: Session[], plan: DayPlan | undefined, date: string, now?: number) {
  const rows: PlanRow[] = (plan?.items ?? []).map(i => ({subject: i.subject, plannedMinutes: i.minutes, actualSeconds: subjectFocus(all, i.subject, date, now)}))
  const planned = rows.reduce((a, r) => a + r.plannedMinutes * 60, 0)
  // Credit each subject only up to its plan, so over-studying one subject cannot hide a missed one.
  const credited = rows.reduce((a, r) => a + Math.min(r.actualSeconds, r.plannedMinutes * 60), 0)
  return {rows, planned, credited, ratio: planned ? credited / planned : null}
}

export interface GoalProgress {actual: number; remaining: number; daysLeft: number; totalDays: number; expected: number; perDay: number | null; complete: boolean; ended: boolean}

/** Hours achieved toward a dated goal and the pace still required. */
export function goalProgress(goal: Goal, all: Session[], today: string, now?: number): GoalProgress {
  const records = all.filter(s => (!goal.subject || s.subject === goal.subject) && (!goal.aim || s.aim === goal.aim))
  let actual = 0
  for (let d = goal.start; d <= goal.end && d <= today; d = shift(d, 1)) { const t = daily(records, d, now); actual += (goal.secondary ? t.secondary : t.focus) / 3600 }
  const remaining = Math.max(0, goal.target - actual)
  const totalDays = dayCount(goal.start, goal.end)
  const daysLeft = today > goal.end ? 0 : dayCount(today < goal.start ? goal.start : today, goal.end)
  const elapsed = Math.min(totalDays, Math.max(0, dayCount(goal.start, today)))
  return {actual, remaining, daysLeft, totalDays, expected: goal.target * elapsed / totalDays, perDay: daysLeft ? remaining / daysLeft : null, complete: remaining === 0, ended: daysLeft === 0}
}

/** Unfinished dated goals ending within the horizon, soonest first. */
export function upcomingDeadlines(goals: Goal[], all: Session[], today: string, now?: number, horizonDays = 45) {
  const limit = shift(today, horizonDays)
  return goals
    .filter(g => g.end >= today && g.end <= limit && g.start <= limit)
    .map(goal => ({goal, progress: goalProgress(goal, all, today, now)}))
    .filter(x => !x.progress.complete)
    .sort((a, b) => a.goal.end.localeCompare(b.goal.end))
}

/** Everything the weekly review page needs, for the Monday-starting week `weekStart`. */
export function weekSummary(store: Store, all: Session[], weekStart: string, today: string, now?: number) {
  const dates = Array.from({length: 7}, (_, i) => shift(weekStart, i))
  const study = all.filter(s => !s.secondary)
  const days = dates.map(date => ({date, future: date > today, ...daily(all, date, now)}))
  const past = days.filter(d => !d.future)
  const sum = (k: 'focus' | 'gross' | 'distraction' | 'breaks' | 'secondary') => days.reduce((a, d) => a + d[k], 0)
  const focus = sum('focus'), distraction = sum('distraction')
  const ranked = [...past].sort((a, b) => b.focus - a.focus)
  const inWeek = study.filter(s => s.date >= weekStart && s.date <= dates[6])
  const reasonTotals = new Map<string, number>()
  for (const s of inWeek) if (s.source === 'timer') for (const seg of segments(s, now)) if (seg.state === 'DISTRACTED') reasonTotals.set(seg.reason ?? 'Unspecified', (reasonTotals.get(seg.reason ?? 'Unspecified') ?? 0) + seg.duration / 1000)
  const subjectActual = new Map<string, number>(), subjectPlanned = new Map<string, number>()
  for (const d of dates) {
    for (const i of store.plans[d]?.items ?? []) subjectPlanned.set(i.subject, (subjectPlanned.get(i.subject) ?? 0) + i.minutes * 60)
    for (const subject of new Set(inWeek.map(s => s.subject))) subjectActual.set(subject, (subjectActual.get(subject) ?? 0) + subjectFocus(all, subject, d, now))
  }
  const subjects = Array.from(new Set([...subjectActual.keys(), ...subjectPlanned.keys()]))
    .map(subject => ({subject, actual: subjectActual.get(subject) ?? 0, planned: subjectPlanned.get(subject) ?? 0}))
    .filter(x => x.actual > 0 || x.planned > 0)
    .sort((a, b) => b.actual - a.actual)
  const threshold = store.preferences.lowProductivity.threshold
  return {
    dates, days, focus, gross: sum('gross'), distraction, breaks: sum('breaks'), secondary: sum('secondary'),
    productivity: focus + distraction ? focus / (focus + distraction) : null,
    activeDays: past.filter(d => d.focus > 0).length,
    best: ranked[0]?.focus ? ranked[0] : null,
    worst: ranked.length > 1 ? ranked[ranked.length - 1] : null,
    sessions: inWeek.length,
    lowSessions: inWeek.filter(s => isLowProductivity(s, threshold)).length,
    knownSessions: inWeek.filter(s => sessionProductivity(s) !== null).length,
    reasons: [...reasonTotals].sort((a, b) => b[1] - a[1]).slice(0, 4),
    subjects,
    planned: [...subjectPlanned.values()].reduce((a, b) => a + b, 0),
  }
}
