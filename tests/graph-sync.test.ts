import {describe, it, expect} from 'vitest'
import {initial, normalize, type Store} from '../src/lib/db'
import {isBackup, mergeBackup, type Backup} from '../src/lib/backup'
import {applyRows, emptySyncState, markSeen, pendingRows, toRows} from '../src/lib/sync'
import {sessionsCsv} from '../src/lib/exporters'
import type {GraphNode} from '../src/lib/graph'
import type {Session} from '../src/lib/engine'

const node = (id: string, name: string, updatedAt = 1, extra: Partial<GraphNode> = {}): GraphNode =>
  ({id, name, kind: 'subject', status: 'active', createdAt: 1, updatedAt, ...extra})
const store = (patch: Partial<Store> = {}): Store => normalize({...initial, ...patch})
const rec = (id: string, extra: Partial<Session> = {}): Session => ({
  id, date: '2026-12-12', subject: 'Maths', project: '', aim: '', method: 'Manual entry', tags: [], notes: '', source: 'manual',
  events: [], gross: 3600, focus: 3000, distraction: 600, breaks: 0, ...extra,
})

describe('graph in backups', () => {
  it('older backups without a graph still validate, merge, and leave the local graph alone', () => {
    const old = {version: 1, exportedAt: '', sessions: [rec('s1')]} as Backup
    expect(isBackup(old)).toBe(true)
    const local = store({nodes: [node('a', 'Algebra')]})
    expect(mergeBackup(local, old).store.nodes).toEqual(local.nodes)
  })
  it('merges nodes by ID with the newer edit winning, and honours deletions', () => {
    const local = store({nodes: [node('a', 'Algebra', 5), node('b', 'Biology', 5)]})
    const incoming = {version: 1, exportedAt: '', sessions: [], nodes: [node('a', 'Algebra II', 9), node('b', 'Old biology', 2), node('c', 'Chemistry', 3)], tombstones: {b: 10}} as Backup
    const nodes = mergeBackup(local, incoming).store.nodes
    expect(nodes.map(n => n.name).sort()).toEqual(['Algebra II', 'Chemistry'])
  })
  it('rejects a backup with malformed nodes', () => {
    expect(isBackup({version: 1, exportedAt: '', sessions: [], nodes: [{id: 'x'}]})).toBe(false)
  })
  it('old stores without nodes load with an empty graph', () => {
    const {nodes: _n, ...legacy} = initial
    expect(normalize(legacy as Store).nodes).toEqual([])
  })
})

describe('graph in cloud sync', () => {
  it('pushes nodes as rows and merges pulled nodes by edit time', () => {
    const a = store({nodes: [node('n1', 'Equity', 5)]})
    const rows = toRows(a).filter(r => r.kind === 'node')
    expect(rows).toEqual([{kind: 'node', id: 'n1', data: a.nodes[0], updated_at: 5}])
    const b = store({nodes: [node('n1', 'Equity (old)', 2)]})
    const {store: merged, changed} = applyRows(b, rows)
    expect(merged.nodes[0].name).toBe('Equity')
    expect(changed).toBe(1)
    // An older copy arriving later does not win.
    expect(applyRows(merged, [{kind: 'node', id: 'n1', data: node('n1', 'Stale', 1), updated_at: 1}]).store.nodes[0].name).toBe('Equity')
  })
  it('a renamed node is pending again, and a tombstone removes it on the other device', () => {
    const a = store({nodes: [node('n1', 'Equity', 5)]})
    const seen = markSeen(emptySyncState(), toRows(a))
    expect(pendingRows(a, seen)).toEqual([])
    const renamed = {...a, nodes: [node('n1', 'Stocks', 8)]}
    expect(pendingRows(renamed, seen).map(r => r.id)).toEqual(['n1'])
    const other = store({nodes: [node('n1', 'Equity', 5)]})
    expect(applyRows(other, [{kind: 'tombstone', id: 'n1', data: {at: 9}, updated_at: 9}]).store.nodes).toEqual([])
  })
  it('skips malformed or mismatched node rows', () => {
    const s = store()
    expect(applyRows(s, [{kind: 'node', id: 'x', data: {id: 'y', name: 'Y', kind: 'subject', status: 'active', updatedAt: 1}, updated_at: 1}, {kind: 'node', id: 'z', data: {id: 'z'}, updated_at: 1}]).store.nodes).toEqual([])
  })
})

describe('CSV export', () => {
  it('keeps the original columns first and appends the node path, intention and next step', () => {
    const nodes = [node('f', 'Finance', 1, {kind: 'field'}), node('e', 'Equity', 1, {parentId: 'f'})]
    const csv = sessionsCsv([rec('s', {nodeId: 'e', intention: 'Finish DCF', nextStep: 'Comps'}), rec('old')], nodes).split('\r\n')
    expect(csv[0].startsWith('"id","date","source","subject","project","aim","method","tags"')).toBe(true)
    expect(csv[0].endsWith('"notes","node_path","intention","next_step"')).toBe(true)
    expect(csv[1].endsWith('"Finance > Equity","Finish DCF","Comps"')).toBe(true)
    expect(csv[2].endsWith('"","",""')).toBe(true)
  })
})
