import type {Goal, Session} from './engine'
import {normalize, type Store} from './db'
import {mergeNodeLists, validNode} from './graph'

export interface Backup extends Partial<Store> {version: 1; exportedAt: string; device?: string}
export interface MergeResult {store: Store; added: number; updated: number; removed: number}

const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

/** Structural check of an Observatory JSON backup before anything is merged. */
export function isBackup(data: unknown): data is Backup {
  const d = data as Backup | null
  return !!d && d.version === 1 && Array.isArray(d.sessions) && d.sessions.every((s: Session) =>
    typeof s.id === 'string' && isDate(s.date) && Array.isArray(s.events) && Array.isArray(s.tags)
    && ['timer', 'manual', 'historical'].includes(s.source) && typeof s.subject === 'string' && typeof s.notes === 'string')
    && (d.goals === undefined || (Array.isArray(d.goals) && d.goals.every((g: Goal) => typeof g.id === 'string' && isDate(g.start) && isDate(g.end))))
    && (d.nodes === undefined || (Array.isArray(d.nodes) && d.nodes.every(validNode)))
}

/** Most recent edit of a session (epoch ms); 0 for untouched historical rows. */
export const edited = (s: Session) => Math.max(s.modifiedAt ?? 0, s.lowReason?.at ?? 0, s.events.at(-1)?.at ?? 0)

/** Union of two keyed maps; the entry with the newer `updatedAt` wins. */
function mergeKeyed<T extends {updatedAt: number}>(a: Record<string, T>, b: Record<string, T> = {}) {
  const out = {...a}
  for (const [k, v] of Object.entries(b)) if (!out[k] || v.updatedAt > out[k].updatedAt) out[k] = v
  return out
}

/**
 * Merge another device's backup into this device's store.
 * - Sessions and goals are combined by ID; for the same ID the more recently edited copy wins.
 * - Deletions (tombstones) from either side are honoured, so deleted records never come back.
 * - Plans and weekly reviews keep the newer entry per date; graph nodes keep the newer edit per ID.
 * - A backup without a graph leaves the local graph as it is.
 * - The local active timer and local preferences stay as they are; category lists are combined.
 */
export function mergeBackup(local: Store, incoming: Backup): MergeResult {
  const other = normalize(incoming)
  const tombstones = {...local.tombstones}
  for (const [id, at] of Object.entries(other.tombstones)) tombstones[id] = Math.max(at, tombstones[id] ?? 0)
  const byId = new Map(local.sessions.map(s => [s.id, s]))
  let added = 0, updated = 0
  for (const s of other.sessions) {
    if (tombstones[s.id] || local.active?.id === s.id) continue
    const mine = byId.get(s.id)
    if (!mine) { byId.set(s.id, s); added++ } else if (edited(s) > edited(mine)) { byId.set(s.id, s); updated++ }
  }
  let removed = 0
  for (const id of byId.keys()) if (tombstones[id]) { byId.delete(id); removed++ }
  const goals = new Map(local.goals.map(g => [g.id, g]))
  for (const g of other.goals) if (!goals.has(g.id) && !tombstones[g.id]) { goals.set(g.id, g); added++ }
  for (const id of goals.keys()) if (tombstones[id]) goals.delete(id)
  const union = (a: string[], b: string[]) => Array.from(new Set([...a, ...b]))
  const p = local.preferences, q = other.preferences
  return {
    added, updated, removed,
    store: {
      ...local, tombstones,
      sessions: [...byId.values()],
      goals: [...goals.values()],
      plans: mergeKeyed(local.plans, other.plans),
      reviews: mergeKeyed(local.reviews, other.reviews),
      nodes: mergeNodeLists(local.nodes, other.nodes.filter(validNode), tombstones),
      importedAt: local.importedAt ?? other.importedAt,
      preferences: {...p, subjects: union(p.subjects, q.subjects), projects: union(p.projects, q.projects), aims: union(p.aims, q.aims)},
    },
  }
}

export function backupJson(store: Store, device: string): string {
  const data: Backup = {version: 1, exportedAt: new Date().toISOString(), device, ...store}
  return JSON.stringify(data, null, 2)
}

/** Short label for this device, used in backup file names. */
export function deviceLabel(): string {
  const ua = navigator.userAgent
  return /Android/i.test(ua) ? 'android' : /iPhone|iPad/i.test(ua) ? 'iphone' : /Mac/i.test(ua) ? 'mac' : /Windows/i.test(ua) ? 'windows' : 'device'
}

/** Whole days since the last backup, or null if never backed up. */
export function daysSinceBackup(store: Store, now: number): number | null {
  return store.lastBackupAt ? Math.floor((now - store.lastBackupAt) / 86400000) : null
}

/** True when there is data worth protecting and the last backup is missing or older than the reminder interval. */
export function backupDue(store: Store, now: number): boolean {
  if (!store.sessions.some(s => s.source !== 'historical') && !store.goals.length) return false
  const days = daysSinceBackup(store, now)
  return days === null || days >= store.preferences.backupReminderDays
}
