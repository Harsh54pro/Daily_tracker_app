import {describe, it, expect} from 'vitest'
import {initial, normalize, type Store} from '../src/lib/db'
import {applyRows, emptySyncState, markSeen, pendingRows, rowKey, toRows, type SyncRow, type SyncState} from '../src/lib/sync'
import type {Session} from '../src/lib/engine'

const rec = (id: string, extra: Partial<Session> = {}): Session => ({
  id, date: '2026-12-12', subject: 'Maths', project: '', aim: '', method: 'Manual entry', tags: [], notes: '', source: 'manual',
  events: [], gross: 3600, focus: 3000, distraction: 600, breaks: 0, ...extra,
})
const store = (patch: Partial<Store> = {}): Store => normalize({...initial, ...patch})

/** In-memory stand-in for observatory_records with the same rules as the database trigger. */
class FakeServer {
  rows = new Map<string, SyncRow & {synced: number}>()
  clock = 0
  push(rows: SyncRow[]) {
    for (const r of rows) {
      const old = this.rows.get(rowKey(r))
      if (old && (r.updated_at < old.updated_at || (r.updated_at === old.updated_at && JSON.stringify(r.data) === JSON.stringify(old.data)))) continue
      this.rows.set(rowKey(r), {...structuredClone(r), synced: ++this.clock})
    }
    for (const t of rows.filter(r => r.kind === 'tombstone')) { this.rows.delete(`session:${t.id}`); this.rows.delete(`goal:${t.id}`) }
  }
  pull(since: number | null) {
    const rows = [...this.rows.values()].filter(r => since === null || r.synced > since).sort((a, b) => a.synced - b.synced)
    return {rows: rows.map(({synced: _s, ...r}) => structuredClone(r)), last: rows.at(-1)?.synced ?? since}
  }
}

/** One device: the same pull → apply → push sequence the app runs. */
class Device {
  state: SyncState = emptySyncState()
  since: number | null = null
  constructor(public store: Store, private server: FakeServer) {}
  sync() {
    const {rows, last} = this.server.pull(this.since)
    const applied = applyRows(this.store, rows)
    if (applied.changed) this.store = applied.store
    this.since = last
    this.state = markSeen(this.state, rows)
    const pending = pendingRows(this.store, this.state)
    this.server.push(pending)
    this.state = markSeen(this.state, pending)
    return {pulled: applied.changed, pushed: pending.length}
  }
}

describe('cloud sync between devices', () => {
  it('copies all history from the laptop to a new phone', () => {
    const server = new FakeServer()
    const laptop = new Device(store({sessions: [rec('a', {source: 'historical'}), rec('b')], plans: {'2026-12-14': {items: [{subject: 'Maths', minutes: 120}], updatedAt: 5}}}), server)
    const phone = new Device(store(), server)
    expect(laptop.sync().pushed).toBe(4) // 2 sessions, 1 plan, preferences
    phone.sync()
    expect(phone.store.sessions.map(s => s.id).sort()).toEqual(['a', 'b'])
    expect(phone.store.plans['2026-12-14'].items[0].minutes).toBe(120)
    expect(laptop.sync()).toEqual({pulled: 0, pushed: 0})
    expect(phone.sync()).toEqual({pulled: 0, pushed: 0})
  })

  it('sends only what changed, and the newer edit wins', () => {
    const server = new FakeServer()
    const laptop = new Device(store({sessions: [rec('s'), rec('t')]}), server)
    const phone = new Device(store(), server)
    laptop.sync(); phone.sync()
    phone.store = {...phone.store, sessions: phone.store.sessions.map(s => s.id === 's' ? {...s, lowReason: {reasons: ['Phone'], note: '', at: 100}} : s)}
    expect(phone.sync().pushed).toBe(1)
    laptop.sync()
    expect(laptop.store.sessions.find(s => s.id === 's')?.lowReason?.reasons).toEqual(['Phone'])
  })

  it('removes a deleted session everywhere and never brings it back', () => {
    const server = new FakeServer()
    const laptop = new Device(store({sessions: [rec('s'), rec('t')]}), server)
    const phone = new Device(store(), server)
    laptop.sync(); phone.sync()
    laptop.store = {...laptop.store, sessions: laptop.store.sessions.filter(s => s.id !== 's'), tombstones: {s: 200}}
    laptop.sync()
    expect(server.rows.has('session:s')).toBe(false)
    phone.sync()
    expect(phone.store.sessions.map(s => s.id)).toEqual(['t'])
    const fresh = new Device(store(), server)
    fresh.sync()
    expect(fresh.store.sessions.map(s => s.id)).toEqual(['t'])
  })

  it('does not let an offline device overwrite a newer edit', () => {
    const server = new FakeServer()
    const laptop = new Device(store({sessions: [rec('s')]}), server)
    const phone = new Device(store(), server)
    laptop.sync(); phone.sync()
    laptop.store = {...laptop.store, sessions: [{...laptop.store.sessions[0], notes: 'newer', modifiedAt: 300}]}
    laptop.sync()
    // The phone edited earlier while offline, and pushes without having pulled the newer copy.
    const stale = {...phone.store.sessions[0], notes: 'older', modifiedAt: 250}
    server.push([{kind: 'session', id: 's', data: stale, updated_at: 250}])
    expect((server.rows.get('session:s')!.data as Session).notes).toBe('newer')
  })

  it('keeps a new device’s default settings from replacing real ones, and keeps the theme per device', () => {
    const server = new FakeServer()
    const laptopStore = store({sessions: [rec('a')]})
    const laptop = new Device({...laptopStore, preferences: {...laptopStore.preferences, name: 'Harsh', weekly: 40, dark: true}}, server)
    const phone = new Device(store(), server)
    laptop.sync(); phone.sync()
    expect(phone.store.preferences.weekly).toBe(40)
    expect(phone.store.preferences.dark).toBe(false)
    phone.store = {...phone.store, preferences: {...phone.store.preferences, weekly: 45}, prefsUpdatedAt: 500}
    phone.sync(); laptop.sync()
    expect(laptop.store.preferences.weekly).toBe(45)
    expect(laptop.store.preferences.dark).toBe(true)
  })

  it('never touches the running timer', () => {
    const active = rec('live', {source: 'timer', events: [{state: 'FOCUSING', at: 1}]})
    const result = applyRows(store({active}), [{kind: 'session', id: 'live', data: rec('live', {notes: 'other device'}), updated_at: 9}])
    expect(result.store.active).toBe(active)
    expect(result.store.sessions).toHaveLength(0)
  })

  it('ignores malformed rows', () => {
    const rows: SyncRow[] = [
      {kind: 'session', id: 'x', data: {id: 'x'}, updated_at: 1},
      {kind: 'session', id: 'y', data: rec('z'), updated_at: 1},
      {kind: 'plan', id: '2026-12-14', data: 'nope', updated_at: 1},
    ]
    const result = applyRows(store(), rows)
    expect(result.changed).toBe(0)
    expect(result.store.sessions).toHaveLength(0)
  })

  it('only shares preferences from a device that has records or edited them', () => {
    expect(toRows(store()).some(r => r.kind === 'prefs')).toBe(false)
    expect(toRows(store({sessions: [rec('a')]})).some(r => r.kind === 'prefs')).toBe(true)
    expect(toRows(store({prefsUpdatedAt: 7})).find(r => r.kind === 'prefs')?.updated_at).toBe(7)
  })
})
