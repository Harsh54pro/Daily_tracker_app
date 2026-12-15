import type {Session, Goal} from './engine'
import {defaultLowRules, type LowProductivityRules} from './insights'
import type {GraphNode} from './graph'

export interface Preferences {
  /** Display name shown in the sidebar and profile. */
  name: string
  daily: number
  weekly: number
  dark: boolean
  subjects: string[]
  projects: string[]
  aims: string[]
  lowProductivity: LowProductivityRules
  /** Remind to back up when the last backup is older than this many days. */
  backupReminderDays: number
}
/** Planned focus for one calendar day. */
export interface DayPlan {items: {subject: string; minutes: number}[]; updatedAt: number}
/** Reflection note for one Monday-starting week. */
export interface WeekReview {note: string; updatedAt: number}
export interface Store {
  sessions: Session[]
  active: Session | null
  goals: Goal[]
  preferences: Preferences
  importedAt?: number
  /** Keyed by ISO date. */
  plans: Record<string, DayPlan>
  /** Keyed by the ISO date of the week's Monday. */
  reviews: Record<string, WeekReview>
  /** Deleted record IDs with deletion time, so a merged backup never brings them back. */
  tombstones: Record<string, number>
  lastBackupAt?: number
  /** Last change to synced preferences (epoch ms); everything except the per-device theme. */
  prefsUpdatedAt?: number
  /** Knowledge graph: fields, subjects, topics, projects, aims and tags. */
  nodes: GraphNode[]
}

export const initial: Store = {
  sessions: [], active: null, goals: [], plans: {}, reviews: {}, tombstones: {}, nodes: [],
  preferences: {
    name: 'Harsh Ranjan', daily: 5, weekly: 35, dark: false,
    subjects: ['Computer Science', 'Economics', 'Mathematics', 'Finance'],
    projects: ['Mini vLLM', 'Master’s thesis', 'Personal learning'],
    aims: ['AI Engineering', 'Academic Research', 'Career Development'],
    lowProductivity: defaultLowRules,
    backupReminderDays: 3,
  },
}

/** Fill fields added after a store was first saved, without touching records. */
export function normalize(value: Partial<Store> | null | undefined): Store {
  if (!value) return initial
  const p: Partial<Preferences> = value.preferences ?? {}
  return {
    ...initial, ...value,
    sessions: value.sessions ?? [], goals: value.goals ?? [], active: value.active ?? null,
    plans: value.plans ?? {}, reviews: value.reviews ?? {}, tombstones: value.tombstones ?? {},
    nodes: Array.isArray(value.nodes) ? value.nodes : [],
    preferences: {...initial.preferences, ...p, lowProductivity: {...defaultLowRules, ...p.lowProductivity}},
  }
}

let dbPromise: Promise<IDBDatabase> | undefined
function open() {
  return dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('study-observatory', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('state')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
async function get<T>(key: string): Promise<T | undefined> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const request = db.transaction('state', 'readonly').objectStore('state').get(key)
    request.onsuccess = () => resolve(request.result as T | undefined)
    request.onerror = () => reject(request.error)
  })
}
async function put(key: string, value: unknown) {
  const db = await open()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('state', 'readwrite')
    tx.objectStore('state').put(value, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}
export async function read(): Promise<Store> { return normalize(await get<Store>('main')) }
export const write = (value: Store) => put('main', value)
/** Settings kept outside the synchronised store (e.g. a desktop backup folder handle). */
export const readLocal = <T>(key: string) => get<T>(`local:${key}`)
export const writeLocal = (key: string, value: unknown) => put(`local:${key}`, value)

export const snapshot = () => {
  const value = JSON.parse(localStorage.getItem('observatory-emergency') ?? 'null') as Store | null
  return value ? normalize(value) : null
}
