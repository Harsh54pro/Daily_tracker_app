import {duration, intervalUsed, totals, type Session} from '../lib/engine'

export type TimerTone = 'idle' | 'focus' | 'distracted' | 'break'

/** What the big clock shows: countdown for Pomodoro, elapsed focus for open-ended sessions. */
export function timerDisplay(active: Session | null, now: number) {
  if (!active) return {clock: '00:00:00', tone: 'idle' as TimerTone, label: 'Ready', progress: 0}
  const state = active.events.at(-1)?.state
  const at = totals(active, now)
  const tone: TimerTone = state === 'DISTRACTED' ? 'distracted' : state === 'SCHEDULED_BREAK' ? 'break' : 'focus'
  const seconds = active.config
    ? state === 'SCHEDULED_BREAK'
      ? Math.max(0, active.config.rest - (now - active.events.at(-1)!.at) / 1000)
      : Math.max(0, active.config.focus - intervalUsed(active, now) / 1000)
    : at.focus ?? 0
  const progress = active.config ? Math.min(1, intervalUsed(active, now) / (active.config.focus * 1000)) : 0
  const label = tone === 'distracted' ? (active.config ? 'Distracted · countdown paused' : 'Distracted') : tone === 'break' ? 'Scheduled break' : 'Focusing'
  return {clock: duration(seconds), tone, label, progress}
}
