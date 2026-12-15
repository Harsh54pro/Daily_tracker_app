import type {Goal, Session} from './engine'
import {edited, mergeBackup, type Backup} from './backup'
import {normalize, type DayPlan, type Preferences, type Store, type WeekReview} from './db'
import {validNode} from './graph'

/**
 * Cloud sync model (pure; the network side is in cloud.ts).
 * Every record becomes one row keyed by (kind, id) with the client edit time `updated_at`.
 * Pull: rows changed on the server since the last pull are merged with the backup rules (newer edit wins,
 * deletions honoured, the running timer untouched). Push: rows edited after they were last pushed or pulled.
 */
export type Kind = 'session' | 'goal' | 'plan' | 'review' | 'prefs' | 'tombstone' | 'node'
export interface SyncRow {kind: Kind; id: string; data: unknown; updated_at: number}
/** Per device and account. `pushed` maps row key to the edit time the server is known to hold. */
export interface SyncState {pushed: Record<string, number>; pulledAt: string | null; syncedAt?: number}

export const emptySyncState = (): SyncState => ({pushed: {}, pulledAt: null})
export const rowKey = (r: {kind: string; id: string}) => `${r.kind}:${r.id}`

/** Preferences shared between devices: all but the theme, which each device keeps for itself. */
export const sharedPrefs = ({dark: _dark, ...rest}: Preferences) => rest
export const prefsChanged = (a: Preferences, b: Preferences) => JSON.stringify(sharedPrefs(a)) !== JSON.stringify(sharedPrefs(b))

export function toRows(s: Store): SyncRow[] {
  const rows: SyncRow[] = [
    ...s.sessions.map(x => ({kind: 'session' as const, id: x.id, data: x, updated_at: edited(x)})),
    ...s.goals.map(g => ({kind: 'goal' as const, id: g.id, data: g, updated_at: g.createdAt})),
    ...Object.entries(s.plans).map(([id, v]) => ({kind: 'plan' as const, id, data: v, updated_at: v.updatedAt})),
    ...Object.entries(s.reviews).map(([id, v]) => ({kind: 'review' as const, id, data: v, updated_at: v.updatedAt})),
    ...Object.entries(s.tombstones).map(([id, at]) => ({kind: 'tombstone' as const, id, data: {at}, updated_at: at})),
    ...s.nodes.map(n => ({kind: 'node' as const, id: n.id, data: n, updated_at: n.updatedAt})),
  ]
  // Preferences are shared once they were edited, or from a device that already holds records,
  // so a brand-new device never overwrites real settings with its defaults.
  const prefsAt = s.prefsUpdatedAt ?? (s.sessions.length ? 1 : undefined)
  if (prefsAt !== undefined) rows.push({kind: 'prefs', id: 'main', data: sharedPrefs(s.preferences), updated_at: prefsAt})
  return rows
}

/** Rows this device has edited since the server last saw them. */
export function pendingRows(s: Store, state: SyncState): SyncRow[] {
  return toRows(s).filter(r => { const k = rowKey(r); return !(k in state.pushed) || r.updated_at > state.pushed[k] })
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const validSession = (v: unknown): v is Session => isObj(v) && typeof v.id === 'string' && typeof v.date === 'string' && Array.isArray(v.events) && Array.isArray(v.tags)
const validGoal = (v: unknown): v is Goal => isObj(v) && typeof v.id === 'string' && typeof v.start === 'string' && typeof v.end === 'string'

export interface ApplyResult {store: Store; changed: number}

/** Merge pulled rows into the local store. Malformed rows are skipped, never trusted. */
export function applyRows(local: Store, rows: SyncRow[]): ApplyResult {
  const incoming: Backup = {version: 1, exportedAt: '', sessions: [], goals: [], plans: {}, reviews: {}, tombstones: {}, nodes: [], preferences: local.preferences}
  let prefs: SyncRow | undefined
  for (const r of rows) {
    if (r.kind === 'session' && validSession(r.data) && r.data.id === r.id) incoming.sessions!.push(r.data)
    else if (r.kind === 'goal' && validGoal(r.data) && r.data.id === r.id) incoming.goals!.push(r.data)
    else if (r.kind === 'plan' && isObj(r.data) && Array.isArray(r.data.items)) incoming.plans![r.id] = r.data as unknown as DayPlan
    else if (r.kind === 'review' && isObj(r.data) && typeof r.data.note === 'string') incoming.reviews![r.id] = r.data as unknown as WeekReview
    else if (r.kind === 'tombstone' && Number.isFinite(r.updated_at)) incoming.tombstones![r.id] = r.updated_at
    else if (r.kind === 'node' && validNode(r.data) && r.data.id === r.id) incoming.nodes!.push(r.data)
    else if (r.kind === 'prefs' && isObj(r.data) && (!prefs || r.updated_at > prefs.updated_at)) prefs = r
  }
  const merged = mergeBackup(local, incoming)
  let store = merged.store
  let changed = merged.added + merged.updated + merged.removed
  for (const [k, v] of Object.entries(incoming.plans!)) if (!local.plans[k] || v.updatedAt > local.plans[k].updatedAt) changed++
  for (const [k, v] of Object.entries(incoming.reviews!)) if (!local.reviews[k] || v.updatedAt > local.reviews[k].updatedAt) changed++
  for (const k of Object.keys(incoming.tombstones!)) if (!(k in local.tombstones)) changed++
  const mine = new Map(local.nodes.map(n => [n.id, n.updatedAt]))
  for (const n of incoming.nodes!) if (!mine.has(n.id) || n.updatedAt > mine.get(n.id)!) changed++
  if (prefs && prefs.updated_at > (local.prefsUpdatedAt ?? 0)) {
    const next = {...normalize({preferences: prefs.data as Preferences}).preferences, dark: local.preferences.dark}
    if (prefsChanged(next, local.preferences)) changed++
    store = {...store, preferences: next, prefsUpdatedAt: prefs.updated_at}
  }
  return {store, changed}
}

/** Record that the server holds these rows at these edit times, so they are not pushed back. */
export function markSeen(state: SyncState, rows: SyncRow[]): SyncState {
  const pushed = {...state.pushed}
  for (const r of rows) { const k = rowKey(r); if (!(k in pushed) || r.updated_at > pushed[k]) pushed[k] = r.updated_at }
  return {...state, pushed}
}
