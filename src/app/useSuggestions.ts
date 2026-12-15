import {useMemo} from 'react'
import {useApp} from './context'
import {aimOptions, suggest, type Suggestion} from '../lib/suggest'

/** Ranked "what next" suggestions, recomputed once a minute rather than on every timer tick. */
export function useSuggestions(limit = 5) {
  const {store, now, graph} = useApp()
  const minute = Math.floor(now / 60000)
  const all = useMemo(() => suggest(store.sessions, store.nodes, minute * 60000, store.plans, 500, graph.resolver),
    [store.sessions, store.nodes, store.plans, minute, graph.resolver])
  const aims = useMemo(() => aimOptions(store.sessions, store.nodes, graph.resolver), [store.sessions, store.nodes, graph.resolver])
  const byNode = useMemo(() => new Map(all.map(s => [s.nodeId, s])), [all])
  return {top: all.slice(0, limit), forNode: (id?: string): Suggestion | undefined => (id ? byNode.get(id) : undefined), aims}
}
