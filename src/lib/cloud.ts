import type {SupabaseClient} from '@supabase/supabase-js'
import {rowKey, type SyncRow} from './sync'

/**
 * Supabase connection. Only the project URL and the public anon key reach the browser;
 * Row Level Security on `observatory_records` limits every user to their own rows.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const cloudConfigured = !!(url && anonKey)

const TABLE = 'observatory_records'
const PAGE = 1000
const BATCH = 400
/** Pull re-reads a few seconds before the last pull, so rows committed out of order are not missed. Merging is idempotent. */
const OVERLAP_MS = 10_000

/** What an emailed sign-in link brought back in the address (#access_token=… or #error=…), read before the client consumes it. */
const linkParams = new URLSearchParams(location.hash.slice(1))
export const arrivedFromLink = linkParams.has('access_token') || linkParams.has('error')
export const linkError = linkParams.get('error_description')?.replace(/\+/g, ' ') ?? null

let client: Promise<SupabaseClient> | undefined
/** The client library is loaded only when sync is configured, keeping it out of the offline-only path. */
export function getClient(): Promise<SupabaseClient> {
  if (!cloudConfigured) return Promise.reject(new Error('Cloud sync is not configured'))
  return client ??= import('@supabase/supabase-js').then(m => m.createClient(url!, anonKey!, {
    auth: {flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'observatory-auth'},
  }))
}

export interface CloudUser {id: string; email: string}

export async function currentUser(): Promise<CloudUser | null> {
  const c = await getClient()
  const {data} = await c.auth.getSession()
  const u = data.session?.user
  return u ? {id: u.id, email: u.email ?? ''} : null
}

export async function onAuthChange(callback: (user: CloudUser | null) => void): Promise<() => void> {
  const c = await getClient()
  const {data} = c.auth.onAuthStateChange((_event, session) => {
    const u = session?.user
    // Defer: Supabase recommends not awaiting other client calls inside this callback.
    setTimeout(() => callback(u ? {id: u.id, email: u.email ?? ''} : null), 0)
  })
  return () => data.subscription.unsubscribe()
}

/**
 * Email a one-time sign-in link. Whichever browser opens it is signed in, so a link that opened in the wrong browser
 * can be copied into the right one. The default Supabase email carries only a link; a code needs custom SMTP.
 */
export async function sendLink(email: string) {
  const c = await getClient()
  const {error} = await c.auth.signInWithOtp({email, options: {shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname}})
  if (error) throw error
}

export async function signOut() {
  const c = await getClient()
  await c.auth.signOut({scope: 'local'})
}

interface PulledRow extends SyncRow {synced_at: string}

/** Rows changed on the server since `since` (an ISO time from a previous pull), oldest first. */
export async function pull(since: string | null): Promise<{rows: SyncRow[]; last: string | null}> {
  const c = await getClient()
  const rows: SyncRow[] = []
  let last = since
  const from = since ? new Date(new Date(since).getTime() - OVERLAP_MS).toISOString() : null
  for (let offset = 0; ; offset += PAGE) {
    let q = c.from(TABLE).select('kind,id,data,updated_at,synced_at')
    if (from) q = q.gt('synced_at', from)
    const {data, error} = await q.order('synced_at').order('kind').order('id').range(offset, offset + PAGE - 1)
    if (error) throw error
    const page = (data ?? []) as PulledRow[]
    for (const r of page) { rows.push({kind: r.kind, id: r.id, data: r.data, updated_at: Number(r.updated_at)}); last = r.synced_at }
    if (page.length < PAGE) break
  }
  return {rows, last}
}

/** Upsert rows in batches. The server keeps the newer edit if another device got there first. */
export async function push(userId: string, rows: SyncRow[]) {
  const c = await getClient()
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH).map(r => ({user_id: userId, kind: r.kind, id: r.id, data: r.data, updated_at: r.updated_at}))
    const {error} = await c.from(TABLE).upsert(batch, {onConflict: 'user_id,kind,id'})
    if (error) throw error
  }
  // A deletion removes the record's own row; the tombstone row keeps other devices from bringing it back.
  const deleted = [...new Set(rows.filter(r => r.kind === 'tombstone').map(r => r.id))]
  for (let i = 0; i < deleted.length; i += 100) {
    const {error} = await c.from(TABLE).delete().in('kind', ['session', 'goal', 'node']).in('id', deleted.slice(i, i + 100))
    if (error) throw error
  }
}

