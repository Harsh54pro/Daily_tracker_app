import {totals, type Session} from './engine'

/**
 * Knowledge graph of what you study.
 * - A tree of Field › Subject › Topic. Fields and subjects are areas you file things in; you work on a Topic
 *   or a Project, so only those can be picked for a session (`sessionKinds`).
 * - A Project can belong to several areas at once (its `parentId` plus `alsoIn`): its time counts fully in
 *   each area and everything above them, every ancestor once (`ancestorsOf`).
 * - Aims (what the work is for: an exam, an internship) and tags sit beside the tree. A session picks one
 *   topic or project, optionally one aim, and any tags.
 * Sessions keep plain-text snapshots (subject / project / aim / tags) written when they start, so renaming,
 * moving, merging or archiving a node never changes past sessions or the existing analytics.
 */
export type NodeKind = 'field' | 'subject' | 'topic' | 'project' | 'aim' | 'tag'
export const treeKinds = ['field', 'subject', 'topic', 'project'] as const
export type TreeKind = typeof treeKinds[number]
export const kindLabel: Record<NodeKind, string> = {field: 'Field', subject: 'Subject', topic: 'Topic', project: 'Project', aim: 'Aim', tag: 'Tag'}
export const allKinds: NodeKind[] = [...treeKinds, 'aim', 'tag']
/** What a session can be recorded on. You study a topic or work on a project, never a whole field or subject. */
export const sessionKinds = ['topic', 'project'] as const
export const isSessionKind = (k: NodeKind | undefined) => k === 'topic' || k === 'project'

export interface GraphNode {
  id: string
  name: string
  kind: NodeKind
  /** Tree kinds only. */
  parentId?: string
  /** Projects only: further areas the project belongs to, besides `parentId`. */
  alsoIn?: string[]
  status: 'active' | 'archived'
  /** Set when this node was merged into another; sessions recorded on it count toward that node. */
  mergedInto?: string
  createdAt: number
  /** Last edit (epoch ms); the newer copy wins when devices merge. */
  updatedAt: number
}

export const MAX_DEPTH = 6
export const isTreeKind = (k: NodeKind): k is TreeKind => (treeKinds as readonly string[]).includes(k)
export type NodeIndex = Map<string, GraphNode>
export const indexNodes = (nodes: GraphNode[]): NodeIndex => new Map(nodes.map(n => [n.id, n]))
const live = (n: GraphNode) => n.status === 'active' && !n.mergedInto

/** Key that treats spelling variants as the same name: case, spacing, punctuation and a trailing "s". */
export const normKey = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '').replace(/s$/, '')
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** The node itself, or the node it was merged into (following merges, cycle-safe). */
export function canonical(id: string | undefined, index: NodeIndex): GraphNode | undefined {
  let n = id ? index.get(id) : undefined
  for (let i = 0; n?.mergedInto && i < 10; i++) n = index.get(n.mergedInto) ?? n
  return n
}

/** Root → node along parent links. Bad data (cycles, missing parents, excessive depth) is cut off safely. */
export function pathOf(id: string | undefined, index: NodeIndex): GraphNode[] {
  const out: GraphNode[] = [], seen = new Set<string>()
  let n = canonical(id, index)
  while (n && !seen.has(n.id) && out.length < MAX_DEPTH + 2) {
    seen.add(n.id); out.unshift(n)
    n = isTreeKind(n.kind) && n.parentId ? canonical(n.parentId, index) : undefined
  }
  return out
}
export const pathText = (id: string | undefined, index: NodeIndex, sep = ' › ') => pathOf(id, index).map(n => n.name).join(sep)

/** Every area a node sits in: its parent and, for a project, each linked area. */
export const parentsOf = (n: GraphNode): string[] =>
  !isTreeKind(n.kind) ? [] : [...new Set([n.parentId, ...(n.kind === 'project' ? n.alsoIn ?? [] : [])].filter((x): x is string => !!x))]

/** True when `n` sits directly in `parentId` (or at the top level when undefined), counting a project's links. */
export const isChildOf = (n: GraphNode, parentId: string | undefined) => parentId === undefined ? !n.parentId : parentsOf(n).includes(parentId)

/**
 * The node and every node above it through all parents and project links, each once (cycle- and merge-safe).
 * Hours roll up along this, so a project in two areas adds to both, and to a field above both only once.
 */
export function ancestorsOf(id: string | undefined, index: NodeIndex): GraphNode[] {
  const out: GraphNode[] = [], seen = new Set<string>(), queue = [canonical(id, index)]
  while (queue.length && out.length < 200) {
    const n = queue.shift()
    if (!n || seen.has(n.id)) continue
    seen.add(n.id); out.push(n)
    for (const p of parentsOf(n)) queue.push(canonical(p, index))
  }
  return out
}

/** Active children of a node (or the roots when `parentId` is undefined), A–Z. A linked project appears in each of its areas. */
export function children(parentId: string | undefined, nodes: GraphNode[]): GraphNode[] {
  return nodes.filter(n => live(n) && isTreeKind(n.kind) && isChildOf(n, parentId)).sort((a, b) => a.name.localeCompare(b.name))
}

/** Every node under `id` in the tree (not including it), through project links too. */
export function descendants(id: string, nodes: GraphNode[]): Set<string> {
  const byParent = new Map<string, string[]>()
  for (const n of nodes) for (const p of parentsOf(n)) byParent.set(p, [...(byParent.get(p) ?? []), n.id])
  const out = new Set<string>(), stack = [...(byParent.get(id) ?? [])]
  while (stack.length) { const c = stack.pop()!; if (out.has(c) || c === id) continue; out.add(c); stack.push(...(byParent.get(c) ?? [])) }
  return out
}

/** True when putting `nodeId` under `parentId` would make it its own ancestor. */
export function wouldCreateCycle(nodeId: string, parentId: string | undefined, index: NodeIndex): boolean {
  if (!parentId) return false
  return parentId === nodeId || ancestorsOf(parentId, index).some(n => n.id === nodeId)
}

export interface Snapshot {subject: string; project: string; aim: string; tags: string[]}

/**
 * Plain-text fields stored on a session: subject is the nearest Subject on the path (else the nearest Field,
 * then Project, else the picked node itself), project the nearest Project, aim the chosen aim, tags the tag names.
 */
export function resolveSnapshot(nodeId: string | undefined, aimId: string | undefined, tagIds: string[], index: NodeIndex): Snapshot {
  const up = pathOf(nodeId, index).reverse()
  const near = (k: NodeKind) => up.find(n => n.kind === k)?.name
  return {
    subject: near('subject') ?? near('field') ?? near('project') ?? up[0]?.name ?? '',
    project: near('project') ?? '',
    aim: canonical(aimId, index)?.name ?? '',
    tags: [...new Set(tagIds.map(t => canonical(t, index)?.name).filter((x): x is string => !!x))],
  }
}

const uuid = () => globalThis.crypto.randomUUID()
const cleanName = (name: string) => {
  const v = name.replace(/\s+/g, ' ').trim().slice(0, 80)
  if (!v) throw new Error('Give it a name.')
  return v
}

/** The existing node a new one would duplicate: same name among siblings (tree) or among all aims / tags. */
export function findDuplicate(nodes: GraphNode[], name: string, kind: NodeKind, parentId?: string, except?: string): GraphNode | undefined {
  return nodes.find(n => n.id !== except && !n.mergedInto && same(n.name, name) && (isTreeKind(kind)
    ? isTreeKind(n.kind) && (n.parentId ?? undefined) === (parentId ?? undefined)
    : n.kind === kind))
}

/**
 * Active tree items with the same name (ignoring case, punctuation and a plural "s") somewhere else in the tree.
 * Creating one more would split sessions between two items, so the UI offers to move or reuse these first.
 */
export function sameNameElsewhere(nodes: GraphNode[], name: string, kind: NodeKind, parentId?: string): GraphNode[] {
  const k = normKey(name)
  if (!k || !isTreeKind(kind)) return []
  return nodes.filter(n => isTreeKind(n.kind) && !n.mergedInto && n.status === 'active' && normKey(n.name) === k
    && !((n.parentId ?? undefined) === (parentId ?? undefined) && same(n.name, name)))
}

/** Groups of two or more active tree items that share a name: likely duplicates whose hours are split. */
export function duplicateGroups(nodes: GraphNode[]): GraphNode[][] {
  const groups = new Map<string, GraphNode[]>()
  for (const n of nodes) if (isTreeKind(n.kind) && !n.mergedInto && n.status === 'active') {
    const k = normKey(n.name)
    if (k) groups.set(k, [...(groups.get(k) ?? []), n])
  }
  return [...groups.values()].filter(g => g.length > 1)
}

const TOPIC_NEEDS_PARENT = 'A topic goes inside a field, subject, topic or project. Choose where it belongs.'

function checkParent(parentId: string | undefined, index: NodeIndex) {
  if (!parentId) return
  const p = canonical(parentId, index)
  if (!p || !isTreeKind(p.kind)) throw new Error('That parent is not part of the tree.')
  if (pathOf(p.id, index).length >= MAX_DEPTH) throw new Error(`The tree is at most ${MAX_DEPTH} levels deep.`)
}

export interface CreateResult {nodes: GraphNode[]; node: GraphNode; created: boolean}

/** Add a node, or return the existing one with the same name in the same place (restoring it if archived). */
export function createNode(nodes: GraphNode[], input: {name: string; kind: NodeKind; parentId?: string; id?: string}, now = Date.now()): CreateResult {
  const name = cleanName(input.name), index = indexNodes(nodes)
  const parentId = isTreeKind(input.kind) ? canonical(input.parentId, index)?.id : undefined
  if (input.kind === 'topic' && !parentId) throw new Error(TOPIC_NEEDS_PARENT)
  checkParent(parentId, index)
  const dup = findDuplicate(nodes, name, input.kind, parentId)
  if (dup) {
    if (dup.status === 'active') return {nodes, node: dup, created: false}
    const restored = {...dup, status: 'active' as const, updatedAt: now}
    return {nodes: nodes.map(n => n.id === dup.id ? restored : n), node: restored, created: false}
  }
  const node: GraphNode = {id: input.id ?? uuid(), name, kind: input.kind, status: 'active', createdAt: now, updatedAt: now, ...(parentId ? {parentId} : {})}
  return {nodes: [...nodes, node], node, created: true}
}

function patchNode(nodes: GraphNode[], id: string, patch: Partial<GraphNode>, now: number): GraphNode[] {
  if (!nodes.some(n => n.id === id)) throw new Error('That item no longer exists.')
  return nodes.map(n => n.id === id ? {...n, ...patch, updatedAt: now} : n)
}

export function renameNode(nodes: GraphNode[], id: string, name: string, now = Date.now()): GraphNode[] {
  const n = indexNodes(nodes).get(id), clean = cleanName(name)
  if (n && findDuplicate(nodes, clean, n.kind, n.parentId, id)) throw new Error(`“${clean}” already exists here. Merge them instead.`)
  return patchNode(nodes, id, {name: clean}, now)
}

/** Change between Field / Subject / Topic / Project. Aims and tags keep their kind. */
export function setKind(nodes: GraphNode[], id: string, kind: NodeKind, now = Date.now()): GraphNode[] {
  const n = indexNodes(nodes).get(id)
  if (!n || !isTreeKind(n.kind) || !isTreeKind(kind)) throw new Error('Only fields, subjects, topics and projects can change type.')
  if (kind === 'topic' && !n.parentId) throw new Error(TOPIC_NEEDS_PARENT)
  if (kind === 'project' || !n.alsoIn?.length) return patchNode(nodes, id, {kind}, now)
  // Only projects belong to several areas; anything else keeps just its main one.
  const {alsoIn: _links, ...rest} = n
  return nodes.map(x => x.id === id ? {...rest, kind, updatedAt: now} : x)
}

/** Add another area (field, subject or topic) a project belongs to. A project without an area gets this as its first. */
export function linkProject(nodes: GraphNode[], projectId: string, areaId: string, now = Date.now()): GraphNode[] {
  const index = indexNodes(nodes), p = index.get(projectId), area = canonical(areaId, index)
  if (!p || p.kind !== 'project') throw new Error('Only projects can belong to several areas.')
  if (!area || !isTreeKind(area.kind)) throw new Error('Pick a field, subject or topic.')
  if (parentsOf(p).includes(area.id)) return nodes
  if (wouldCreateCycle(p.id, area.id, index)) throw new Error(`“${area.name}” is inside “${p.name}”.`)
  checkParent(area.id, index)
  return nodes.map(x => x.id !== p.id ? x : p.parentId ? {...p, alsoIn: [...(p.alsoIn ?? []), area.id], updatedAt: now} : {...p, parentId: area.id, updatedAt: now})
}

/** Take a project out of one of its areas. If that was its main area, the next linked one takes over. */
export function unlinkProject(nodes: GraphNode[], projectId: string, areaId: string, now = Date.now()): GraphNode[] {
  const p = indexNodes(nodes).get(projectId)
  if (!p || p.kind !== 'project') return nodes
  const rest = (p.alsoIn ?? []).filter(id => id !== areaId)
  const {parentId: _p, alsoIn: _a, ...base} = p
  const main = p.parentId === areaId ? rest.shift() : p.parentId
  return nodes.map(x => x.id !== p.id ? x : {...base, ...(main ? {parentId: main} : {}), ...(rest.length ? {alsoIn: rest} : {}), updatedAt: now})
}

/** Put a tree node under another (or at the top level when `parentId` is undefined). */
export function moveNode(nodes: GraphNode[], id: string, parentId: string | undefined, now = Date.now()): GraphNode[] {
  const index = indexNodes(nodes), n = index.get(id)
  if (!n || !isTreeKind(n.kind)) throw new Error('Only fields, subjects, topics and projects can be moved.')
  const target = canonical(parentId, index)?.id
  if (n.kind === 'topic' && !target) throw new Error(TOPIC_NEEDS_PARENT)
  if (wouldCreateCycle(id, target, index)) throw new Error('Something cannot go inside itself.')
  checkParent(target, index)
  if (findDuplicate(nodes, n.name, n.kind, target, id)) throw new Error(`There is already a “${n.name}” there. Merge them instead.`)
  const {parentId: _old, alsoIn, ...rest} = n
  const links = (alsoIn ?? []).filter(x => x !== target)
  return nodes.map(x => x.id === id ? {...rest, ...(target ? {parentId: target} : {}), ...(links.length ? {alsoIn: links} : {}), updatedAt: now} : x)
}

export const archiveNode = (nodes: GraphNode[], id: string, now = Date.now()) => patchNode(nodes, id, {status: 'archived'}, now)
export const restoreNode = (nodes: GraphNode[], id: string, now = Date.now()) => patchNode(nodes, id, {status: 'active'}, now)

/**
 * Merge `removeId` into `keepId`: its children move to the kept node and it becomes a pointer, so sessions
 * recorded on it count toward the kept node. Sessions themselves are untouched.
 */
export function mergeNodes(nodes: GraphNode[], removeId: string, keepId: string, now = Date.now()): GraphNode[] {
  const index = indexNodes(nodes), a = index.get(removeId), b = canonical(keepId, index)
  if (!a || !b || a.id === b.id) throw new Error('Choose two different items to merge.')
  if (isTreeKind(a.kind) !== isTreeKind(b.kind) || (!isTreeKind(a.kind) && a.kind !== b.kind)) throw new Error('Only items of the same kind can be merged.')
  if (descendants(a.id, nodes).has(b.id)) throw new Error(`“${b.name}” is inside “${a.name}”. Move it out first.`)
  return nodes.map(n => {
    if (n.id === a.id) return {...n, status: 'archived', mergedInto: b.id, updatedAt: now}
    if (!isTreeKind(n.kind) || !parentsOf(n).includes(a.id)) return n
    const parentId = n.parentId === a.id ? b.id : n.parentId
    const links = [...new Set((n.alsoIn ?? []).map(x => x === a.id ? b.id : x))].filter(x => x !== parentId && x !== n.id)
    const {alsoIn: _l, ...rest} = n
    return {...rest, ...(parentId ? {parentId} : {}), ...(links.length ? {alsoIn: links} : {}), updatedAt: now}
  })
}

/** Remove an unused node; its children move up to its parent. Returns the id to record as deleted. */
export function deleteNode(nodes: GraphNode[], id: string, used: boolean, now = Date.now()): GraphNode[] {
  if (used) throw new Error('Sessions are recorded on this. Archive it instead, so their history stays intact.')
  const n = indexNodes(nodes).get(id)
  if (!n) return nodes
  return nodes.filter(x => x.id !== id)
    .map(x => x.alsoIn?.includes(id) ? (({alsoIn, ...r}) => { const links = alsoIn!.filter(l => l !== id); return {...r, ...(links.length ? {alsoIn: links} : {}), updatedAt: now} })(x) : x)
    .map(x => x.parentId === id ? (n.parentId ? {...x, parentId: n.parentId, updatedAt: now} : (({parentId: _p, ...r}) => ({...r, updatedAt: now}))(x)) : x)
}

/** Maps plain-text names on older sessions to nodes, so history counts toward the graph without being edited. */
export interface LegacyIndex {tree: Map<string, string>; aim: Map<string, string>; tag: Map<string, string>}
export function legacyIndex(nodes: GraphNode[]): LegacyIndex {
  const out: LegacyIndex = {tree: new Map(), aim: new Map(), tag: new Map()}
  // Subjects first, then other tree kinds; oldest first so the mapping is stable.
  const order = (n: GraphNode) => (n.kind === 'subject' ? 0 : n.kind === 'topic' ? 1 : n.kind === 'field' ? 2 : 3)
  const sorted = [...nodes].filter(n => !n.mergedInto).sort((a, b) => order(a) - order(b) || a.createdAt - b.createdAt || a.id.localeCompare(b.id))
  for (const n of sorted) {
    const map = isTreeKind(n.kind) ? out.tree : n.kind === 'aim' ? out.aim : out.tag, k = normKey(n.name)
    if (k && !map.has(k)) map.set(k, n.id)
  }
  // Names of merged nodes keep pointing at the node they were merged into.
  for (const n of nodes) if (n.mergedInto) {
    const map = isTreeKind(n.kind) ? out.tree : n.kind === 'aim' ? out.aim : out.tag, k = normKey(n.name)
    if (k && !map.has(k)) map.set(k, n.mergedInto)
  }
  return out
}

export interface Resolver {index: NodeIndex; legacy: LegacyIndex}
export const resolver = (nodes: GraphNode[]): Resolver => ({index: indexNodes(nodes), legacy: legacyIndex(nodes)})

/** The tree node a session counts toward: its own `nodeId`, else its subject matched by name. */
export function sessionNode(s: Session, r: Resolver): string | undefined {
  return canonical(s.nodeId ?? r.legacy.tree.get(normKey(s.subject)), r.index)?.id
}
export function sessionAim(s: Session, r: Resolver): string | undefined {
  return canonical(s.aimId ?? (s.aim ? r.legacy.aim.get(normKey(s.aim)) : undefined), r.index)?.id
}
export function sessionTags(s: Session, r: Resolver): string[] {
  const ids = s.tagIds ?? s.tags.map(t => r.legacy.tag.get(normKey(t))).filter((x): x is string => !!x)
  return [...new Set(ids.map(id => canonical(id, r.index)?.id).filter((x): x is string => !!x))]
}

export interface Usage {own: number; total: number; sessions: number; totalSessions: number}

/** Focused seconds and session counts per node: on the node itself, and including everything beneath it. */
export function rollup(sessions: Session[], nodes: GraphNode[], r: Resolver = resolver(nodes)): Map<string, Usage> {
  const out = new Map<string, Usage>()
  const at = (id: string) => { let u = out.get(id); if (!u) out.set(id, u = {own: 0, total: 0, sessions: 0, totalSessions: 0}); return u }
  for (const s of sessions) {
    if (s.secondary) continue
    const focus = totals(s).focus ?? 0, node = sessionNode(s, r)
    if (node) {
      const own = at(node); own.own += focus; own.sessions++
      for (const n of ancestorsOf(node, r.index)) { const u = at(n.id); u.total += focus; u.totalSessions++ }
    }
    for (const id of [sessionAim(s, r), ...sessionTags(s, r)]) if (id) { const u = at(id); u.own += focus; u.total += focus; u.sessions++; u.totalSessions++ }
  }
  return out
}

export interface SearchHit {node: GraphNode; path: string; score: number}

/** Type-ahead over active nodes: whole-name and word-start matches first, then anywhere, then path matches. */
export function searchNodes(query: string, nodes: GraphNode[], kinds: readonly NodeKind[] = treeKinds, limit = 8, index = indexNodes(nodes)): SearchHit[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const hits: SearchHit[] = []
  for (const n of nodes) {
    if (!live(n) || !kinds.includes(n.kind)) continue
    const name = n.name.toLowerCase(), path = pathText(n.id, index)
    const score = name === q ? 5 : name.startsWith(q) ? 4 : name.split(/[\s\-/&]+/).some(w => w.startsWith(q)) ? 3 : name.includes(q) ? 2
      : path.toLowerCase().includes(q) ? 1 : subsequence(q, name) ? .5 : 0
    if (score) hits.push({node: n, path, score})
  }
  return hits.sort((a, b) => b.score - a.score || a.node.name.length - b.node.name.length || a.node.name.localeCompare(b.node.name)).slice(0, limit)
}
const subsequence = (q: string, s: string) => { let i = 0; for (const c of s) if (c === q[i]) i++; return q.length > 2 && i === q.length }

/** A proposed node when building the graph from existing sessions. */
export interface Proposal {id: string; kind: NodeKind; name: string; variants: string[]; sessions: number; exists: boolean}

/**
 * Propose subjects, aims, projects and tags from history. Spelling variants are grouped under the most used
 * spelling. IDs are derived from the name, so running it twice (or on two devices) yields the same nodes.
 * Sessions are only read.
 */
export function proposeFromHistory(sessions: Session[], nodes: GraphNode[]): Proposal[] {
  const groups = new Map<string, {kind: NodeKind; counts: Map<string, number>; sessions: number}>()
  const add = (kind: NodeKind, raw: string) => {
    const name = raw.replace(/\s+/g, ' ').trim(), key = normKey(name)
    if (!key) return
    const id = `h:${kind}:${key}`
    let g = groups.get(id)
    if (!g) groups.set(id, g = {kind, counts: new Map(), sessions: 0})
    g.counts.set(name, (g.counts.get(name) ?? 0) + 1); g.sessions++
  }
  for (const s of sessions) {
    if (s.secondary) continue
    if (s.subject) add('subject', s.subject)
    if (s.project) add('project', s.project)
    if (s.aim) add('aim', s.aim)
    for (const t of s.tags) add('tag', t)
  }
  const legacy = legacyIndex(nodes), ids = new Set(nodes.map(n => n.id))
  const order: Record<string, number> = {subject: 0, project: 1, aim: 2, tag: 3}
  return [...groups.entries()].map(([id, g]) => {
    const variants = [...g.counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([v]) => v)
    const map = isTreeKind(g.kind) ? legacy.tree : g.kind === 'aim' ? legacy.aim : legacy.tag
    return {id, kind: g.kind, name: variants[0], variants, sessions: g.sessions, exists: ids.has(id) || map.has(normKey(variants[0]))}
  }).sort((a, b) => order[a.kind] - order[b.kind] || b.sessions - a.sessions || a.name.localeCompare(b.name))
}

/** Add the chosen proposals as top-level nodes. Existing ones are left alone. */
export function applyProposals(nodes: GraphNode[], proposals: Proposal[], now = Date.now()): GraphNode[] {
  const ids = new Set(nodes.map(n => n.id))
  const added = proposals.filter(p => !p.exists && !ids.has(p.id)).map((p): GraphNode => ({id: p.id, name: p.name.slice(0, 80), kind: p.kind, status: 'active', createdAt: now, updatedAt: now}))
  return [...nodes, ...added]
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
/** Structural check for a node from a backup or another device. */
export function validNode(v: unknown): v is GraphNode {
  return isObj(v) && typeof v.id === 'string' && v.id.length > 0 && v.id.length <= 200 && typeof v.name === 'string' && v.name.length > 0
    && allKinds.includes(v.kind as NodeKind) && (v.status === 'active' || v.status === 'archived') && Number.isFinite(v.updatedAt)
    && (v.parentId === undefined || typeof v.parentId === 'string') && (v.mergedInto === undefined || typeof v.mergedInto === 'string')
    && (v.alsoIn === undefined || (Array.isArray(v.alsoIn) && v.alsoIn.every(x => typeof x === 'string')))
}

/** Combine two node lists by ID; the newer edit wins. Deleted IDs are dropped. */
export function mergeNodeLists(a: GraphNode[], b: GraphNode[], tombstones: Record<string, number> = {}): GraphNode[] {
  const out = new Map(a.map(n => [n.id, n]))
  for (const n of b) { const mine = out.get(n.id); if (!mine || n.updatedAt > mine.updatedAt) out.set(n.id, n) }
  for (const id of out.keys()) if (tombstones[id]) out.delete(id)
  return [...out.values()]
}
