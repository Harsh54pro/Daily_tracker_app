import {describe, it, expect} from 'vitest'
import {initial, normalize} from '../src/lib/db'
import {goalProgress, planProgress, upcomingDeadlines, weekSummary} from '../src/lib/planning'
import type {Goal, Session} from '../src/lib/engine'

const rec = (id: string, date: string, subject: string, focus: number, distraction = 0, extra: Partial<Session> = {}): Session => ({
  id, date, subject, project: '', aim: '', method: 'Manual entry', tags: [], notes: '', source: 'manual', events: [],
  gross: focus + distraction, focus, distraction, breaks: 0, ...extra,
})
const goal = (patch: Partial<Goal>): Goal => ({id: 'g', name: 'G', target: 10, start: '2026-12-07', end: '2026-12-13', subject: '', secondary: false, createdAt: 0, ...patch})

describe('day plan progress', () => {
  it('credits each subject only up to its plan', () => {
    const all = [rec('a', '2026-12-13', 'Maths', 3 * 3600), rec('b', '2026-12-13', 'Finance', 1800)]
    const p = planProgress(all, {items: [{subject: 'Maths', minutes: 60}, {subject: 'Finance', minutes: 60}], updatedAt: 0}, '2026-12-13')
    expect(p.planned).toBe(7200)
    expect(p.credited).toBe(3600 + 1800)
    expect(p.ratio).toBeCloseTo(0.75)
    expect(p.rows[0].actualSeconds).toBe(3 * 3600)
  })
  it('has no ratio without a plan', () => {
    expect(planProgress([], undefined, '2026-12-13').ratio).toBeNull()
  })
})

describe('goal progress and deadlines', () => {
  it('computes remaining hours and required daily pace', () => {
    const g = goal({target: 10, start: '2026-12-10', end: '2026-12-19'})
    const p = goalProgress(g, [rec('a', '2026-12-10', 'Maths', 4 * 3600)], '2026-12-13')
    expect(p.actual).toBe(4)
    expect(p.daysLeft).toBe(7)
    expect(p.perDay).toBeCloseTo(6 / 7)
    expect(p.expected).toBeCloseTo(4)
  })
  it('filters by aim', () => {
    const g = goal({aim: 'CFA L1', target: 5})
    const all = [rec('a', '2026-12-08', 'Finance', 3600, 0, {aim: 'CFA L1'}), rec('b', '2026-12-08', 'Finance', 7200, 0, {aim: 'Other'})]
    expect(goalProgress(g, all, '2026-12-13').actual).toBe(1)
  })
  it('handles ended and completed goals', () => {
    expect(goalProgress(goal({end: '2026-12-12'}), [], '2026-12-13')).toMatchObject({daysLeft: 0, perDay: null, ended: true})
    expect(goalProgress(goal({target: 1}), [rec('a', '2026-12-08', 'X', 3600)], '2026-12-13').complete).toBe(true)
  })
  it('lists unfinished deadlines soonest first within the horizon', () => {
    const goals = [goal({id: 'late', end: '2027-03-01'}), goal({id: 'b', end: '2026-12-31'}), goal({id: 'a', end: '2026-12-20'}), goal({id: 'past', end: '2026-12-01'})]
    expect(upcomingDeadlines(goals, [], '2026-12-13').map(x => x.goal.id)).toEqual(['a', 'b'])
  })
})

describe('weekly review', () => {
  it('summarises focus, best day, low sessions and planned allocation', () => {
    const store = normalize({...initial, plans: {'2026-12-08': {items: [{subject: 'Maths', minutes: 120}], updatedAt: 0}}})
    const all = [rec('a', '2026-12-08', 'Maths', 3600), rec('b', '2026-12-09', 'Maths', 7200, 3600), rec('c', '2026-12-15', 'Maths', 3600)]
    const w = weekSummary(store, all, '2026-12-07', '2026-12-13')
    expect(w.focus).toBe(3 * 3600)
    expect(w.best?.date).toBe('2026-12-09')
    expect(w.activeDays).toBe(2)
    expect(w.sessions).toBe(2)
    expect(w.lowSessions).toBe(1)
    expect(w.subjects).toEqual([{subject: 'Maths', actual: 3 * 3600, planned: 7200}])
    expect(w.productivity).toBeCloseTo(0.75)
  })
})
