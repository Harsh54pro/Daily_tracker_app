import {shift, type Session} from './engine'

export interface Combo {
  subject: string; project: string; aim: string
  mode: 'open' | 'pomodoro'; focusMinutes: number; breakMinutes: number; cycles: number
  count: number; last: string
}

/**
 * Most frequent subject / project / aim / timer combinations in the recent window,
 * so a familiar session can start with one tap. Ties go to the most recently used.
 */
export function topCombos(sessions: Session[], today: string, limit = 4, windowDays = 90): Combo[] {
  const from = shift(today, -windowDays)
  const map = new Map<string, Combo>()
  for (const s of sessions) {
    if (s.secondary || s.date < from || s.date > today || !s.subject) continue
    const mode = s.config ? 'pomodoro' : 'open'
    const focusMinutes = s.config ? Math.round(s.config.focus / 60) : 25
    const breakMinutes = s.config ? Math.round(s.config.rest / 60) : 5
    const key = [s.subject, s.project, s.aim, mode, focusMinutes, breakMinutes].join('|')
    const c = map.get(key)
    if (c) { c.count++; if (s.date > c.last) c.last = s.date }
    else map.set(key, {subject: s.subject, project: s.project, aim: s.aim, mode, focusMinutes, breakMinutes, cycles: s.config?.cycles ?? 4, count: 1, last: s.date})
  }
  return [...map.values()].sort((a, b) => b.count - a.count || b.last.localeCompare(a.last)).slice(0, limit)
}
