/**
 * Readable text for any error. Supabase returns plain objects ({message, details, hint, code}), which `String()` turns into
 * "[object Object]". A rejected record kind means the database is older than the app (a migration has not been run).
 */
export function errorText(e: unknown): string {
  if (typeof e === 'string') return e
  const o = (e ?? {}) as {message?: unknown; details?: unknown; hint?: unknown; code?: unknown}
  const text = [o.message, o.details, o.hint].filter(x => typeof x === 'string' && x).join(' · ')
  if (o.code === '23514' && /kind/.test(text)) return 'The cloud database needs a one-time update before Library items can sync (run supabase/migrations/20261215000000_graph_nodes.sql). Sessions and everything else still sync.'
  if (text) return text
  if (e instanceof Error) return e.message
  try { return JSON.stringify(e) } catch { return 'Unknown error' }
}
