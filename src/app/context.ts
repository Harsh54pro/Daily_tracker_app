import {createContext, useContext} from 'react'
import type {Session, State} from '../lib/engine'
import type {Store} from '../lib/db'
import type {AutoBackupStatus} from '../lib/autoBackup'
import type {GraphNode, NodeKind, Resolver} from '../lib/graph'

export type Page = 'Today' | 'Focus' | 'Activities' | 'History' | 'Analytics' | 'Review' | 'Goals' | 'Library' | 'Settings'
/** `plan:<ISO date>` opens the day planner for that date. */
export type Modal = 'manual' | 'activity' | 'goal' | `plan:${string}` | null
export interface ImportData {
  records: Session[]
  issues: unknown[]
  summary: {studyRecords: number; activities: number; grossHours: number; secondaryHours: number; firstDate: string; lastDate: string}
}
/** Selections on the Focus page before a session starts. */
export interface FocusDraft {
  /** The tree node picked in "What are you working on?". */
  nodeId?: string; aimId?: string; tagIds: string[]; intention: string
  mode: 'open' | 'pomodoro'; focusMinutes: number; breakMinutes: number; cycles: number
}

export interface AppState {
  store: Store
  /** Persist a store mutation: emergency snapshot first, then IndexedDB. */
  update: (fn: (s: Store) => Store, quiet?: boolean) => void
  ready: boolean
  online: boolean
  now: number
  today: string
  /** Completed sessions plus the active one, if any. */
  all: Session[]
  active: Session | null
  subjects: string[]
  aims: string[]
  projects: string[]
  page: Page
  go: (p: Page) => void
  notify: (message: string, action?: {label: string; run: () => void}) => void
  error: string
  setError: (message: string) => void
  setModal: (m: Modal) => void
  setDetail: (s: Session | null) => void
  /** Open the low-productivity reason dialog for a completed session. */
  askReason: (id: string) => void
  importData: ImportData | null
  setImportPreview: (open: boolean) => void
  filters: {
    search: string; setSearch: (v: string) => void
    subject: string; setSubject: (v: string) => void
    date: string; setDate: (v: string) => void
    lowOnly: boolean; setLowOnly: (v: boolean) => void
  }
  draft: FocusDraft
  graph: {
    resolver: Resolver
    /** Apply a graph change; a message adds an Undo toast. Errors are shown and return false. */
    edit: (fn: (nodes: GraphNode[]) => GraphNode[], message?: string) => boolean
    /** Find or create a node (null if the name is invalid). */
    add: (input: {name: string; kind: NodeKind; parentId?: string}) => GraphNode | null
  }
  setDraft: (patch: Partial<FocusDraft>) => void
  startSession: (override?: Partial<FocusDraft>) => void
  changeState: (state: Exclude<State, 'CANCELLED'>, type?: string) => void
  exportData: (csv?: boolean) => void
  /** Delete a completed record and remember the deletion for backup merges. */
  deleteRecord: (id: string) => void
  backup: {
    lastAt?: number
    due: boolean
    now: () => void
    share: (() => Promise<void>) | null
    restore: (file: File) => Promise<void>
    folder: {status: AutoBackupStatus; name?: string; choose: () => void; resume: () => void; turnOff: () => void}
    persisted: boolean | null
    requestPersist: () => void
  }
  mini: {supported: boolean; open: boolean; toggle: () => void}
  cloud: CloudState
  subjectColor: (subject: string) => string
}

const Context = createContext<AppState | null>(null)
export const AppProvider = Context.Provider
export function useApp(): AppState {
  const value = useContext(Context)
  if (!value) throw new Error('useApp must be used inside AppProvider')
  return value
}

export const palette = ['#35735b', '#90a86a', '#c6ac76', '#8d96b5', '#a87969', '#72a6a1']

export type CloudStatus = 'off' | 'signed-out' | 'syncing' | 'synced' | 'offline' | 'error'
/** Cloud sync state; `off` when the build has no Supabase settings. */
export interface CloudState {
  status: CloudStatus
  email?: string
  lastSyncAt?: number
  message?: string
  sendLink: (email: string) => Promise<void>
  signOut: () => Promise<void>
  syncNow: () => void
}
