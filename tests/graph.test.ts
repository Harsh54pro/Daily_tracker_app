import {describe, it, expect} from 'vitest'
import {
  applyProposals, archiveNode, canonical, children, createNode, deleteNode, descendants, indexNodes, legacyIndex, mergeNodes,
  moveNode, normKey, pathOf, pathText, proposeFromHistory, renameNode, resolveSnapshot, resolver, rollup, searchNodes, sessionNode,
  setKind, wouldCreateCycle, sameNameElsewhere, duplicateGroups, linkProject, unlinkProject, ancestorsOf, isSessionKind, validNode, type GraphNode,
} from '../src/lib/graph'
import type {Session} from '../src/lib/engine'

const T = 1_000_000
const node = (id: string, name: string, kind: GraphNode['kind'], parentId?: string): GraphNode =>
  ({id, name, kind, status: 'active', createdAt: T, updatedAt: T, ...(parentId ? {parentId} : {})})
const rec = (id: string, extra: Partial<Session> = {}): Session => ({
  id, date: '2026-12-01', subject: 'Equity', project: '', aim: 'CFA L1', method: 'Manual entry', tags: [], notes: '', source: 'manual',
  events: [], gross: 3600, focus: 3000, distraction: 600, breaks: 0, ...extra,
})
// Finance › Equity › DCF;  Finance › Fixed Income;  Mini vLLM (project);  CFA L1 (aim);  python (tag)
const base = (): GraphNode[] => [
  node('fin', 'Finance', 'field'), node('eq', 'Equity', 'subject', 'fin'), node('dcf', 'DCF', 'topic', 'eq'),
  node('fi', 'Fixed Income', 'subject', 'fin'), node('vllm', 'Mini vLLM', 'project'), node('cfa', 'CFA L1', 'aim'), node('py', 'python', 'tag'),
]

describe('paths and snapshots', () => {
  it('resolves the path from the root', () => {
    expect(pathOf('dcf', indexNodes(base())).map(n => n.id)).toEqual(['fin', 'eq', 'dcf'])
    expect(pathText('dcf', indexNodes(base()))).toBe('Finance › Equity › DCF')
  })
  it('snapshots subject from the nearest Subject, the aim and the tags', () => {
    expect(resolveSnapshot('dcf', 'cfa', ['py'], indexNodes(base()))).toEqual({subject: 'Equity', project: '', aim: 'CFA L1', tags: ['python']})
  })
  it('falls back to the field, then the node itself, when there is no subject', () => {
    const nodes = [...base(), node('ml', 'Machine learning', 'topic', 'fin'), node('lone', 'Reading', 'topic')]
    expect(resolveSnapshot('ml', undefined, [], indexNodes(nodes)).subject).toBe('Finance')
    expect(resolveSnapshot('lone', undefined, [], indexNodes(nodes))).toEqual({subject: 'Reading', project: '', aim: '', tags: []})
  })
  it('fills the project from the nearest Project on the path', () => {
    const nodes = [...base(), node('kv', 'KV cache', 'topic', 'vllm')]
    expect(resolveSnapshot('kv', undefined, [], indexNodes(nodes))).toMatchObject({subject: 'Mini vLLM', project: 'Mini vLLM'})
  })
  it('survives cycles and missing parents in bad data', () => {
    const bad = [node('a', 'A', 'subject', 'b'), node('b', 'B', 'subject', 'a'), node('c', 'C', 'topic', 'ghost')]
    expect(pathOf('a', indexNodes(bad)).length).toBe(2)
    expect(pathOf('c', indexNodes(bad)).map(n => n.id)).toEqual(['c'])
    const deep = Array.from({length: 30}, (_, i) => node(`n${i}`, `N${i}`, 'topic', i ? `n${i - 1}` : undefined))
    expect(pathOf('n29', indexNodes(deep)).length).toBeLessThanOrEqual(8)
  })
})

describe('editing the graph', () => {
  it('creating a duplicate among siblings returns the existing node', () => {
    const r = createNode(base(), {name: '  equity ', kind: 'topic', parentId: 'fin'})
    expect(r.created).toBe(false)
    expect(r.node.id).toBe('eq')
    // Same name elsewhere is fine.
    expect(createNode(base(), {name: 'Equity', kind: 'topic', parentId: 'fi'}).created).toBe(true)
    // Tags and aims are unique across the whole graph.
    expect(createNode(base(), {name: 'Python', kind: 'tag'}).node.id).toBe('py')
  })
  it('restores an archived duplicate instead of creating another', () => {
    const r = createNode(archiveNode(base(), 'cfa', T + 1), {name: 'cfa l1', kind: 'aim'}, T + 2)
    expect(r.node).toMatchObject({id: 'cfa', status: 'active', updatedAt: T + 2})
  })
  it('rejects moves that would create a cycle', () => {
    const idx = indexNodes(base())
    expect(wouldCreateCycle('fin', 'dcf', idx)).toBe(true)
    expect(() => moveNode(base(), 'fin', 'dcf')).toThrow()
    expect(() => moveNode(base(), 'eq', 'eq')).toThrow()
  })
  it('moves a node and keeps its subtree', () => {
    const nodes = moveNode(base(), 'eq', 'vllm', T + 5)
    expect(pathText('dcf', indexNodes(nodes))).toBe('Mini vLLM › Equity › DCF')
    expect(moveNode(nodes, 'eq', undefined).find(n => n.id === 'eq')!.parentId).toBeUndefined()
  })
  it('renaming refuses a sibling clash and changes only the node', () => {
    expect(() => renameNode(base(), 'fi', 'equity')).toThrow(/Merge/)
    const nodes = renameNode(base(), 'eq', 'Equity investments', T + 3)
    expect(nodes.find(n => n.id === 'eq')).toMatchObject({name: 'Equity investments', updatedAt: T + 3})
  })
  it('changes type only between tree kinds', () => {
    expect(setKind(base(), 'dcf', 'subject').find(n => n.id === 'dcf')!.kind).toBe('subject')
    expect(() => setKind(base(), 'cfa', 'subject')).toThrow()
  })
  it('merges: children move, the merged node points at the kept one', () => {
    const nodes = mergeNodes(base(), 'eq', 'fi', T + 9)
    const idx = indexNodes(nodes)
    expect(idx.get('dcf')!.parentId).toBe('fi')
    expect(idx.get('eq')).toMatchObject({mergedInto: 'fi', status: 'archived'})
    expect(canonical('eq', idx)!.id).toBe('fi')
    expect(children('fin', nodes).map(n => n.id)).toEqual(['fi'])
    expect(() => mergeNodes(base(), 'fin', 'dcf')).toThrow(/inside/)
    expect(() => mergeNodes(base(), 'cfa', 'py')).toThrow()
  })
  it('deletes only unused nodes, moving children up', () => {
    expect(() => deleteNode(base(), 'eq', true)).toThrow(/Archive/)
    const nodes = deleteNode(base(), 'eq', false)
    expect(indexNodes(nodes).get('dcf')!.parentId).toBe('fin')
    expect(descendants('fin', nodes)).toEqual(new Set(['dcf', 'fi']))
  })
})

describe('history and roll-ups', () => {
  const history = [
    rec('1', {subject: 'Equity', aim: 'CFA L1'}), rec('2', {subject: 'equity', aim: 'Mid Sems'}), rec('3', {subject: 'Fixed Income', aim: 'Mid sem'}),
    rec('4', {subject: 'Gym', secondary: true}), rec('5', {subject: 'Data science', aim: 'Mid Sem', tags: ['Python']}), rec('6', {subject: 'Data Science', tags: ['python']}),
  ]
  it('groups spelling variants under the most used spelling, ignoring activities', () => {
    const p = proposeFromHistory(history, [])
    const aims = p.filter(x => x.kind === 'aim')
    expect(aims.find(a => a.id === `h:aim:${normKey('Mid Sems')}`)).toMatchObject({sessions: 3})
    expect(p.find(x => x.name === 'Gym')).toBeUndefined()
    expect(p.filter(x => x.kind === 'subject').map(x => x.sessions).sort()).toEqual([1, 2, 2])
    expect(p.filter(x => x.kind === 'tag')).toHaveLength(1)
  })
  it('is idempotent and never touches sessions', () => {
    const before = structuredClone(history)
    const once = applyProposals([], proposeFromHistory(history, []), T)
    const twice = applyProposals(once, proposeFromHistory(history, once), T + 1)
    expect(twice).toEqual(once)
    expect(history).toEqual(before)
  })
  it('does not propose names that already exist in the graph', () => {
    const p = proposeFromHistory([rec('1')], base())
    expect(p.find(x => x.name === 'Equity')!.exists).toBe(true)
  })
  it('counts older sessions by name, and new ones by node, up the tree', () => {
    const nodes = base()
    const sessions = [rec('a', {subject: 'equity'}), rec('b', {nodeId: 'dcf', subject: 'Equity'}), rec('c', {subject: 'Unknown'}), rec('d', {subject: 'Equity', secondary: true})]
    const u = rollup(sessions, nodes)
    expect(u.get('eq')).toMatchObject({own: 3000, total: 6000, sessions: 1, totalSessions: 2})
    expect(u.get('fin')!.total).toBe(6000)
    expect(u.get('cfa')!.total).toBe(9000)
    expect(sessionNode(rec('x', {subject: 'Equity'}), resolver(mergeNodes(nodes, 'eq', 'fi')))).toBe('fi')
  })
  it('renaming a node changes no session snapshot', () => {
    const s = rec('a', {nodeId: 'eq', subject: 'Equity'})
    renameNode(base(), 'eq', 'Stocks')
    expect(s.subject).toBe('Equity')
    expect(legacyIndex(base()).tree.get(normKey('equity'))).toBe('eq')
  })
})

describe('search', () => {
  it('ranks name matches before path matches and skips archived nodes', () => {
    const nodes = archiveNode([...base(), node('eqd', 'Equity derivatives', 'topic', 'fi')], 'fi')
    const hits = searchNodes('equ', nodes)
    expect(hits[0].node.id).toBe('eq')
    expect(hits.map(h => h.node.id)).not.toContain('fi')
    expect(searchNodes('finance', base()).map(h => h.node.id)[0]).toBe('fin')
    expect(searchNodes('cfa', base())).toEqual([])
    expect(searchNodes('cfa', base(), ['aim'])[0].node.id).toBe('cfa')
  })
})

describe('same-name items elsewhere in the tree', () => {
  const t = 1000
  const ds = {id: 'ds', name: 'Data Science', kind: 'field' as const, status: 'active' as const, createdAt: t, updatedAt: t}
  const ml = {id: 'ml', name: 'Machine learning', kind: 'subject' as const, parentId: 'ds', status: 'active' as const, createdAt: t, updatedAt: t}
  const tm = {id: 'tm', name: 'Training Model', kind: 'topic' as const, parentId: 'ml', status: 'active' as const, createdAt: t, updatedAt: t}
  const loose = {id: 'pr1', name: 'Polynomial regression', kind: 'topic' as const, parentId: 'ds', status: 'active' as const, createdAt: t, updatedAt: t}
  const nodes = [ds, ml, tm, loose]

  it('finds an item with the same name under another parent, ignoring case and plural', () => {
    expect(sameNameElsewhere(nodes, 'Polynomial Regression', 'topic', 'tm').map(n => n.id)).toEqual(['pr1'])
    expect(sameNameElsewhere(nodes, 'polynomial regressions', 'subject', 'tm').map(n => n.id)).toEqual(['pr1'])
    expect(sameNameElsewhere(nodes, 'Polynomial regression', 'topic', 'ds')).toEqual([])
    expect(sameNameElsewhere(nodes, 'Polynomial regression', 'aim')).toEqual([])
    expect(sameNameElsewhere(nodes, 'Ridge', 'topic', 'tm')).toEqual([])
  })

  it('groups duplicates, and merging one into the other moves its hours up the new path', () => {
    const second = createNode(nodes, {name: 'Polynomial Regression', kind: 'topic', parentId: 'tm', id: 'pr2'}, t).nodes
    expect(duplicateGroups(second).map(g => g.map(n => n.id).sort())).toEqual([['pr1', 'pr2']])
    const merged = mergeNodes(second, 'pr1', 'pr2', t + 1)
    expect(duplicateGroups(merged)).toEqual([])
    const session = rec('s1', {nodeId: 'pr1', subject: 'Data Science'})
    const use = rollup([session], merged)
    for (const id of ['pr2', 'tm', 'ml', 'ds']) expect(use.get(id)?.totalSessions).toBe(1)
    expect(use.get('pr1')).toBeUndefined()
  })
})

describe('projects in several areas', () => {
  // Data Science › Machine learning, Data Science › Statistics, Finance › Credit;  Loan model (project) in ML
  const areas = (): GraphNode[] => [
    node('ds', 'Data Science', 'field'), node('ml', 'Machine learning', 'subject', 'ds'), node('st', 'Statistics', 'subject', 'ds'),
    node('fin', 'Finance', 'field'), node('cr', 'Credit', 'subject', 'fin'), node('loan', 'Loan model', 'project', 'ml'),
  ]
  const linked = () => linkProject(linkProject(areas(), 'loan', 'st', T + 1), 'loan', 'cr', T + 2)

  it('only topics and projects can hold a session', () => {
    expect(['field', 'subject', 'topic', 'project', 'aim', 'tag'].filter(k => isSessionKind(k as GraphNode['kind']))).toEqual(['topic', 'project'])
  })
  it('links a project to more areas and lists it in each', () => {
    const nodes = linked(), p = indexNodes(nodes).get('loan')!
    expect([p.parentId, p.alsoIn]).toEqual(['ml', ['st', 'cr']])
    for (const area of ['ml', 'st', 'cr']) expect(children(area, nodes).map(n => n.id)).toContain('loan')
    expect(validNode(p)).toBe(true)
    expect(linkProject(nodes, 'loan', 'st')).toBe(nodes)
  })
  it('counts project time fully in every area, and a shared field once', () => {
    const nodes = linked()
    const use = rollup([rec('s1', {nodeId: 'loan'})], nodes)
    for (const id of ['loan', 'ml', 'st', 'cr', 'fin']) expect(use.get(id)?.total).toBe(3000)
    expect(use.get('ds')).toMatchObject({total: 3000, totalSessions: 1})
    expect(ancestorsOf('loan', indexNodes(nodes)).map(n => n.id).sort()).toEqual(['cr', 'ds', 'fin', 'loan', 'ml', 'st'])
  })
  it('unlinks; removing the main area hands over to the next one', () => {
    const nodes = unlinkProject(linked(), 'loan', 'ml', T + 3), p = indexNodes(nodes).get('loan')!
    expect([p.parentId, p.alsoIn]).toEqual(['st', ['cr']])
    const last = unlinkProject(unlinkProject(nodes, 'loan', 'cr'), 'loan', 'st'), q = indexNodes(last).get('loan')!
    expect([q.parentId, q.alsoIn]).toEqual([undefined, undefined])
  })
  it('keeps links right through merges, deletes and kind changes', () => {
    const merged = mergeNodes(linked(), 'st', 'ml', T + 4)
    expect(indexNodes(merged).get('loan')!.alsoIn).toEqual(['cr'])
    const deleted = deleteNode(linked(), 'cr', false, T + 5)
    expect(indexNodes(deleted).get('loan')!.alsoIn).toEqual(['st'])
    expect(indexNodes(setKind(linked(), 'loan', 'topic', T + 6)).get('loan')!.alsoIn).toBeUndefined()
  })
  it('refuses to link a project into something inside it', () => {
    const nodes = [...areas(), node('eda', 'EDA', 'topic', 'loan')]
    expect(() => linkProject(nodes, 'loan', 'eda')).toThrow(/inside/)
    expect(() => linkProject(nodes, 'ml', 'st')).toThrow(/Only projects/)
  })
})

describe('topics always sit inside something', () => {
  it('refuses a top-level topic when creating, moving or changing type', () => {
    expect(() => createNode(base(), {name: 'Ridge', kind: 'topic'})).toThrow(/Choose where it belongs/)
    expect(createNode(base(), {name: 'Ridge', kind: 'topic', parentId: 'eq'}).node.parentId).toBe('eq')
    expect(createNode(base(), {name: 'Pong bot', kind: 'project'}).created).toBe(true)
    expect(() => moveNode(base(), 'dcf', undefined)).toThrow(/Choose where it belongs/)
    expect(() => setKind(base(), 'fin', 'topic')).toThrow(/Choose where it belongs/)
  })
})
