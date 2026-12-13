import {describe, it, expect} from 'vitest'
import {initial, normalize, type Store} from '../src/lib/db'
import {backupDue, isBackup, mergeBackup, type Backup} from '../src/lib/backup'
import type {Session} from '../src/lib/engine'

const day = 86400000, now = Date.parse('2026-12-13T12:00:00+05:30')
const rec = (id: string, extra: Partial<Session> = {}): Session => ({
  id, date: '2026-12-12', subject: 'Maths', project: '', aim: '', method: 'Manual entry', tags: [], notes: '', source: 'manual',
  events: [], gross: 3600, focus: 3000, distraction: 600, breaks: 0, ...extra,
})
const store = (patch: Partial<Store>): Store => normalize({...initial, ...patch})
const backup = (patch: Partial<Store>): Backup => ({version: 1, exportedAt: '2026-12-13T00:00:00Z', ...store(patch)})

describe('backup merge between devices', () => {
  it('adds records recorded on the other device', () => {
    const r = mergeBackup(store({sessions: [rec('laptop')]}), backup({sessions: [rec('phone')]}))
    expect(r.store.sessions.map(s => s.id).sort()).toEqual(['laptop', 'phone'])
    expect(r.added).toBe(1)
  })
  it('is idempotent when the same backup is merged twice', () => {
    const b = backup({sessions: [rec('phone')]})
    const once = mergeBackup(store({}), b).store
    const twice = mergeBackup(once, b)
    expect(twice.store.sessions).toHaveLength(1)
    expect(twice.added + twice.updated + twice.removed).toBe(0)
  })
  it('keeps the more recently edited copy of the same session', () => {
    const old = rec('s'), reasoned = rec('s', {lowReason: {reasons: ['Fatigue'], note: '', at: now}})
    expect(mergeBackup(store({sessions: [old]}), backup({sessions: [reasoned]})).store.sessions[0].lowReason?.reasons).toEqual(['Fatigue'])
    expect(mergeBackup(store({sessions: [reasoned]}), backup({sessions: [old]})).store.sessions[0].lowReason?.reasons).toEqual(['Fatigue'])
  })
  it('never resurrects a deleted record, from either side', () => {
    expect(mergeBackup(store({tombstones: {gone: now}}), backup({sessions: [rec('gone')]})).store.sessions).toHaveLength(0)
    const r = mergeBackup(store({sessions: [rec('gone')]}), backup({tombstones: {gone: now}}))
    expect(r.store.sessions).toHaveLength(0)
    expect(r.removed).toBe(1)
    expect(r.store.tombstones.gone).toBe(now)
  })
  it('keeps the local active timer and never imports the other device\'s timer as completed', () => {
    const active = rec('live', {source: 'timer'})
    const r = mergeBackup(store({active}), backup({sessions: [rec('live', {source: 'timer', modifiedAt: now})]}))
    expect(r.store.active?.id).toBe('live')
    expect(r.store.sessions).toHaveLength(0)
  })
  it('keeps the newer plan and review per date and combines category lists', () => {
    const r = mergeBackup(
      store({plans: {'2026-12-13': {items: [{subject: 'A', minutes: 60}], updatedAt: 1}}, preferences: {...initial.preferences, subjects: ['A']}}),
      backup({plans: {'2026-12-13': {items: [{subject: 'B', minutes: 30}], updatedAt: 2}}, reviews: {'2026-12-07': {note: 'ok', updatedAt: 1}}, preferences: {...initial.preferences, subjects: ['B']}}))
    expect(r.store.plans['2026-12-13'].items[0].subject).toBe('B')
    expect(r.store.reviews['2026-12-07'].note).toBe('ok')
    expect(r.store.preferences.subjects).toEqual(['A', 'B'])
  })
})

describe('backup validation and reminders', () => {
  it('rejects malformed backups', () => {
    expect(isBackup({version: 1, sessions: [rec('x')]})).toBe(true)
    expect(isBackup({version: 2, sessions: []})).toBe(false)
    expect(isBackup({version: 1, sessions: [{id: 1}]})).toBe(false)
    expect(isBackup(null)).toBe(false)
  })
  it('reminds only when there is new data and the backup is stale', () => {
    expect(backupDue(store({}), now)).toBe(false)
    expect(backupDue(store({sessions: [rec('h', {source: 'historical'})]}), now)).toBe(false)
    expect(backupDue(store({sessions: [rec('x')]}), now)).toBe(true)
    expect(backupDue(store({sessions: [rec('x')], lastBackupAt: now - 2 * day}), now)).toBe(false)
    expect(backupDue(store({sessions: [rec('x')], lastBackupAt: now - 3 * day}), now)).toBe(true)
  })
})
