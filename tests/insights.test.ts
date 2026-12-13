import {describe, it, expect} from 'vitest'
import {transition, type Session} from '../src/lib/engine'
import {defaultLowRules, isLowProductivity, lowProductivitySummary, lowReasonText, needsLowReason, sessionProductivity} from '../src/lib/insights'

const base = Date.parse('2026-12-13T10:00:00+05:30')
const manual = (id: string, date: string, focus: number, distraction: number, extra: Partial<Session> = {}): Session => ({
  id, date, subject: 'Test', project: '', aim: '', method: 'Manual entry', tags: [], notes: '', source: 'manual', events: [],
  gross: focus + distraction, focus, distraction, breaks: 0, ...extra,
})
const timer = (focusMin: number, distractMin: number, breakMin = 0): Session => {
  let s: Session = {id: 'timer', date: '2026-12-13', subject: 'Test', project: '', aim: '', method: 'Open-ended focus', tags: [], notes: '', source: 'timer', events: [{at: base, state: 'FOCUSING', type: 'SESSION_STARTED'}]}
  let t = base + focusMin * 60000
  if (breakMin) { s = transition(s, 'SCHEDULED_BREAK', t); t += breakMin * 60000; s = transition(s, 'FOCUSING', t) }
  s = transition(s, 'DISTRACTED', t); t += distractMin * 60000
  return transition(s, 'COMPLETED', t)
}

describe('session productivity', () => {
  it('excludes scheduled breaks from timer productivity', () => {
    expect(sessionProductivity(timer(60, 20, 30))).toBeCloseTo(0.75)
  })
  it('treats exactly the threshold as not low', () => {
    expect(isLowProductivity(timer(60, 20), 75)).toBe(false)
    expect(isLowProductivity(timer(59, 21), 75)).toBe(true)
  })
  it('returns null for secondary activities and unknown productivity', () => {
    expect(sessionProductivity(manual('a', '2026-12-13', 100, 0, {secondary: true}))).toBeNull()
    expect(sessionProductivity(manual('b', '2026-12-13', 0, 0, {focus: null, distraction: null, gross: 600}))).toBeNull()
  })
})

describe('low-productivity reasons', () => {
  it('requires a reason only for non-historical low sessions without one', () => {
    const low = manual('a', '2026-12-13', 600, 400)
    expect(needsLowReason(low, 75)).toBe(true)
    expect(needsLowReason({...low, lowReason: {reasons: ['Fatigue'], note: '', at: base}}, 75)).toBe(false)
    expect(needsLowReason({...low, lowReason: {reasons: [], note: '   ', at: base}}, 75)).toBe(true)
    expect(needsLowReason({...low, source: 'historical'}, 75)).toBe(false)
    expect(needsLowReason(manual('b', '2026-12-13', 900, 100), 75)).toBe(false)
  })
  it('uses the workbook Distractions column for historical rows', () => {
    const h = manual('h', '2026-01-05', 600, 600, {source: 'historical', raw: {Distractions: ' Street noise '}})
    expect(lowReasonText(h)).toBe('Street noise')
  })
})

describe('low-productivity warning', () => {
  const lows = (n: number, date = '2026-12-13') => Array.from({length: n}, (_, i) => manual(`l${date}${i}`, date, 500, 500))
  it('activates at the configured count within the window', () => {
    expect(lowProductivitySummary(lows(4), '2026-12-13', defaultLowRules).active).toBe(false)
    const s = lowProductivitySummary(lows(5), '2026-12-13', defaultLowRules)
    expect(s.active).toBe(true)
    expect(s.count).toBe(5)
    expect(s.missingReasons).toHaveLength(5)
  })
  it('ignores sessions outside the rolling window and productive sessions', () => {
    const records = [...lows(3, '2026-12-07'), ...lows(3, '2026-12-06'), manual('ok', '2026-12-13', 900, 100)]
    const s = lowProductivitySummary(records, '2026-12-13', defaultLowRules)
    expect(s.from).toBe('2026-12-07')
    expect(s.count).toBe(3)
    expect(s.active).toBe(false)
  })
  it('ranks the most common reasons', () => {
    const r = (id: string, reasons: string[]) => manual(id, '2026-12-12', 100, 900, {lowReason: {reasons, note: '', at: base}})
    const s = lowProductivitySummary([r('1', ['Phone']), r('2', ['Phone', 'Fatigue']), r('3', ['Fatigue']), r('4', ['Phone'])], '2026-12-13', defaultLowRules)
    expect(s.topReasons[0]).toEqual({reason: 'Phone', count: 3})
    expect(s.topReasons[1]).toEqual({reason: 'Fatigue', count: 2})
  })
})

import {lowImprovement, lowPatterns, startHour} from '../src/lib/insights'

describe('low-productivity patterns', () => {
  const at = (id: string, date: string, hour: number, focus: number, distraction: number, extra: Partial<Session> = {}) =>
    manual(id, date, focus, distraction, {start: `${date}T${String(hour).padStart(2, '0')}:00:00+05:30`, ...extra})
  it('reads the session start hour in Kolkata time', () => {
    expect(startHour(at('a', '2026-12-13', 22, 1, 0))).toBe(22)
  })
  it('reports late-night sessions when they are clearly worse than average', () => {
    const records = [
      ...Array.from({length: 6}, (_, i) => at(`m${i}`, `2026-12-0${i + 1}`, 9, 900, 100)),
      ...Array.from({length: 4}, (_, i) => at(`n${i}`, `2026-12-0${i + 1}`, 22, 400, 600)),
    ]
    const patterns = lowPatterns(records, '2026-12-01', '2026-12-13', 75)
    expect(patterns[0].text).toContain('Late-night (after 9 PM) sessions are often below 75%')
    expect(patterns[0]).toMatchObject({lows: 4, total: 4})
  })
  it('stays silent with too little data', () => {
    expect(lowPatterns([at('a', '2026-12-01', 22, 1, 9), at('b', '2026-12-02', 22, 1, 9)], '2026-12-01', '2026-12-13', 75)).toEqual([])
  })
  it('names a dominant recorded reason', () => {
    const r = (i: number, reason: string) => at(`r${i}`, '2026-12-05', 9 + i, 100, 900, {lowReason: {reasons: [reason], note: '', at: 0}})
    const ok = Array.from({length: 4}, (_, i) => at(`ok${i}`, '2026-12-06', 9, 900, 100))
    expect(lowPatterns([r(1, 'Phone'), r(2, 'Phone'), r(3, 'Phone'), r(4, 'Fatigue'), ...ok], '2026-12-01', '2026-12-13', 75)[0].text).toBe('Phone is behind 3 of 4 low sessions')
  })
})

describe('low-productivity improvement', () => {
  const s = (id: string, date: string, low: boolean) => manual(id, date, low ? 500 : 900, low ? 500 : 100)
  it('recognises a clean week with enough sessions', () => {
    const week = Array.from({length: 5}, (_, i) => s(`c${i}`, `2026-12-${String(9 + i).padStart(2, "0")}`, false))
    expect(lowImprovement(week, '2026-12-13', defaultLowRules)).toBe('No sessions below 75% in the last 7 days (5 sessions).')
  })
  it('reports a clear drop in the low-session rate', () => {
    const prev = Array.from({length: 6}, (_, i) => s(`p${i}`, '2026-12-03', i < 4))
    const cur = Array.from({length: 6}, (_, i) => s(`c${i}`, '2026-12-10', i < 1))
    expect(lowImprovement([...prev, ...cur], '2026-12-13', defaultLowRules)).toContain('down from 4 of 6')
  })
  it('says nothing when the sample is small or there is no improvement', () => {
    expect(lowImprovement([s('a', '2026-12-12', false)], '2026-12-13', defaultLowRules)).toBeNull()
    const same = [...Array.from({length: 5}, (_, i) => s(`p${i}`, '2026-12-03', i < 2)), ...Array.from({length: 5}, (_, i) => s(`c${i}`, '2026-12-10', i < 2))]
    expect(lowImprovement(same, '2026-12-13', defaultLowRules)).toBeNull()
  })
})
