import {shift, totals, type Session} from './engine'

/** Configurable rules for low-productivity reasons and the Today warning. */
export interface LowProductivityRules {
  /** A session is "low" when focus productivity is strictly below this percentage. */
  threshold: number
  /** Show the Today warning once at least this many low sessions fall inside the window. */
  count: number
  /** Rolling window in calendar days, ending today (inclusive). */
  windowDays: number
}

export const defaultLowRules: LowProductivityRules = {threshold: 75, count: 5, windowDays: 7}

export const lowReasonOptions = [
  'Phone', 'Social media', 'Fatigue', 'Poor sleep', 'Overthinking', 'Difficult material',
  'Unclear plan', 'Interruptions', 'Stress', 'Health', 'Other',
] as const

/**
 * Focus productivity of one study session: focus / (focus + distraction).
 * Scheduled breaks are excluded. Returns null for secondary activities, unknown
 * historical productivity, or a session with no focus or distraction time.
 */
export function sessionProductivity(s: Session, now?: number): number | null {
  if (s.secondary) return null
  const t = totals(s, now)
  if (t.focus === null) return null
  const denominator = t.focus + (t.distraction ?? 0)
  return denominator > 0 ? t.focus / denominator : null
}

/** Epoch milliseconds a session began: first timer event, recorded start, or local midnight of its date. */
export function startedAt(s: Session): number {
  return s.events[0]?.at ?? Date.parse(s.start ?? `${s.date}T00:00:00+05:30`)
}

export function isLowProductivity(s: Session, threshold: number, now?: number): boolean {
  const p = sessionProductivity(s, now)
  return p !== null && p * 100 < threshold
}

/** The reason text the user recorded, or for workbook rows, the original "Distractions" column. */
export function lowReasonText(s: Session): string {
  if (s.lowReason) return [...s.lowReason.reasons, s.lowReason.note.trim()].filter(Boolean).join(' · ')
  const raw = s.raw as Record<string, unknown> | undefined
  const historical = raw?.Distractions
  return typeof historical === 'string' ? historical.trim() : ''
}

export function hasLowReason(s: Session): boolean {
  return !!s.lowReason && (s.lowReason.reasons.length > 0 || s.lowReason.note.trim().length > 0)
}

/**
 * A completed timer or manual session below the threshold that still has no reason.
 * Imported historical rows are never demanded a reason; their workbook notes are kept as-is.
 */
export function needsLowReason(s: Session, threshold: number): boolean {
  return s.source !== 'historical' && isLowProductivity(s, threshold) && !hasLowReason(s)
}

export interface LowProductivitySummary {
  from: string
  to: string
  sessions: Session[]
  count: number
  active: boolean
  missingReasons: Session[]
  topReasons: {reason: string; count: number}[]
}

/** Low-productivity sessions dated within the rolling window ending on `today`. */
export function lowProductivitySummary(sessions: Session[], today: string, rules: LowProductivityRules): LowProductivitySummary {
  const from = shift(today, -(Math.max(1, rules.windowDays) - 1))
  const low = sessions
    .filter(s => !s.secondary && s.date >= from && s.date <= today && isLowProductivity(s, rules.threshold))
    .sort((a, b) => startedAt(b) - startedAt(a))
  const counts = new Map<string, number>()
  for (const s of low) {
    const reasons = s.lowReason?.reasons.length ? s.lowReason.reasons : lowReasonText(s) ? [lowReasonText(s)] : []
    for (const r of reasons) counts.set(r, (counts.get(r) ?? 0) + 1)
  }
  return {
    from, to: today, sessions: low, count: low.length,
    active: low.length >= Math.max(1, rules.count),
    missingReasons: low.filter(s => needsLowReason(s, rules.threshold)),
    topReasons: [...counts].map(([reason, count]) => ({reason, count})).sort((a, b) => b.count - a.count).slice(0, 3),
  }
}

/** Local (Asia/Kolkata) hour a session started. */
export function startHour(s: Session): number {
  return new Date(startedAt(s) + 5.5 * 3600000).getUTCHours()
}
export function dayPart(hour: number): string {
  return hour >= 5 && hour < 12 ? 'Morning' : hour < 17 && hour >= 12 ? 'Afternoon' : hour >= 17 && hour < 21 ? 'Evening (5–9 PM)' : 'Late-night (after 9 PM)'
}

export interface LowPattern {text: string; lows: number; total: number}

/**
 * Where low-productivity sessions concentrate within [from, to]. A group is reported only when it
 * has enough sessions and its low rate clearly exceeds the overall rate. Observational, not causal.
 */
export function lowPatterns(sessions: Session[], from: string, to: string, threshold: number, minSample = 4): LowPattern[] {
  const known = sessions.filter(s => !s.secondary && s.date >= from && s.date <= to && sessionProductivity(s) !== null)
  if (known.length < 2 * minSample) return []
  const isLow = (s: Session) => isLowProductivity(s, threshold)
  const lows = known.filter(isLow)
  if (lows.length < 2) return []
  const overall = lows.length / known.length
  const groups: {label: (k: string) => string; key: (s: Session) => string}[] = [
    {label: k => `${k} sessions are often below ${threshold}%`, key: s => dayPart(startHour(s))},
    {label: k => `${k} sessions are often below ${threshold}%`, key: s => s.subject},
    {label: k => `${k}s are your weakest day`, key: s => new Date(`${s.date}T12:00:00Z`).toLocaleDateString('en-US', {weekday: 'long', timeZone: 'UTC'})},
  ]
  const found: (LowPattern & {score: number})[] = []
  for (const g of groups) {
    const buckets = new Map<string, Session[]>()
    for (const s of known) buckets.set(g.key(s), [...buckets.get(g.key(s)) ?? [], s])
    for (const [k, list] of buckets) {
      const n = list.length, l = list.filter(isLow).length, rate = l / n
      if (n >= minSample && l >= 2 && rate >= 0.4 && rate >= overall + 0.2) found.push({text: `${g.label(k)}: ${l} of ${n} below ${threshold}% (overall ${Math.round(overall * 100)}%)`, lows: l, total: n, score: (rate - overall) * Math.sqrt(n)})
    }
  }
  const reasons = new Map<string, number>()
  for (const s of lows) for (const r of s.lowReason?.reasons ?? []) reasons.set(r, (reasons.get(r) ?? 0) + 1)
  const top = [...reasons].sort((a, b) => b[1] - a[1])[0]
  if (top && top[1] >= 3 && top[1] / lows.length >= 0.4) found.push({text: `${top[0]} is behind ${top[1]} of ${lows.length} low sessions`, lows: top[1], total: lows.length, score: 99})
  return found.sort((a, b) => b.score - a.score).slice(0, 3).map(({text, lows, total}) => ({text, lows, total}))
}

/**
 * A factual improvement message comparing the current window with the one before it.
 * Needs at least `minSample` sessions with known productivity in each window.
 */
export function lowImprovement(sessions: Session[], today: string, rules: LowProductivityRules, minSample = 5): string | null {
  const w = Math.max(1, rules.windowDays)
  const range = (from: string, to: string) => sessions.filter(s => !s.secondary && s.date >= from && s.date <= to && sessionProductivity(s) !== null)
  const cur = range(shift(today, -(w - 1)), today), prev = range(shift(today, -(2 * w - 1)), shift(today, -w))
  if (cur.length < minSample) return null
  const cl = cur.filter(s => isLowProductivity(s, rules.threshold)).length
  if (cl === 0) return `No sessions below ${rules.threshold}% in the last ${w} days (${cur.length} sessions).`
  if (prev.length < minSample) return null
  const pl = prev.filter(s => isLowProductivity(s, rules.threshold)).length
  if (cl / cur.length <= pl / prev.length - 0.15) return `Fewer low sessions: ${cl} of ${cur.length} in the last ${w} days, down from ${pl} of ${prev.length} the ${w} days before.`
  return null
}
