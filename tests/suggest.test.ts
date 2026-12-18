import {describe, it, expect} from 'vitest'
import {aimOptions, suggest, tagsUsedWith} from '../src/lib/suggest'
import {archiveNode, resolver, type GraphNode} from '../src/lib/graph'
import type {Session} from '../src/lib/engine'

const H = 3600000, D = 24 * H
// 2026-12-15 10:00 IST (a Tuesday)
const NOW = Date.parse('2026-12-15T10:00:00+05:30')
const node = (id: string, name: string, kind: GraphNode['kind'] = 'topic', createdAt = 0): GraphNode => ({id, name, kind, status: 'active', createdAt, updatedAt: createdAt})
const nodes = [node('a', 'Alpha'), node('b', 'Beta'), node('c', 'Gamma'), node('aim1', 'CFA L1', 'aim'), node('aim2', 'Mid Sems', 'aim'), node('t', 'python', 'tag')]
const at = (id: string, nodeId: string, ms: number, extra: Partial<Session> = {}): Session => ({
  id, date: new Date(ms + 5.5 * H).toISOString().slice(0, 10), subject: nodes.find(n => n.id === nodeId)!.name, project: '', aim: '', method: 'Open-ended focus',
  tags: [], notes: '', source: 'timer', nodeId, events: [{at: ms, state: 'FOCUSING', type: 'SESSION_STARTED'}, {at: ms + H, state: 'COMPLETED', type: 'SESSION_COMPLETED'}], ...extra,
})

describe('suggestions', () => {
  it('prefers a recent node over an older frequent one', () => {
    const sessions = [at('1', 'b', NOW - 2 * H), ...Array.from({length: 6}, (_, i) => at(`f${i}`, 'a', NOW - (20 + i) * D))]
    expect(suggest(sessions, nodes, NOW)[0].nodeId).toBe('b')
  })
  it('prefers frequent use when recency is similar', () => {
    const sessions = [at('1', 'a', NOW - 3 * D), at('2', 'a', NOW - 4 * D), at('3', 'a', NOW - 5 * D), at('4', 'b', NOW - 3 * D)]
    expect(suggest(sessions, nodes, NOW)[0].nodeId).toBe('a')
  })
  it('boosts what you usually start at this hour', () => {
    const morning = [1, 2, 3, 4].map(i => at(`m${i}`, 'a', NOW - i * D))
    const evening = [1, 2, 3, 4].map(i => at(`e${i}`, 'b', NOW - i * D + 9 * H))
    const s = suggest([...morning, ...evening], nodes, NOW)
    expect(s[0].nodeId).toBe('a')
    expect(s[0].reasons).toContain('Usually at this hour')
  })
  it('boosts a subject with planned time left today', () => {
    const sessions = [at('1', 'a', NOW - 1 * D), at('2', 'b', NOW - 1 * D)]
    const plans = {'2026-12-15': {items: [{subject: 'Beta', minutes: 120}], updatedAt: 0}}
    const s = suggest(sessions, nodes, NOW, plans)
    expect(s[0].nodeId).toBe('b')
    expect(s[0].reasons[0]).toBe('Plan: 2.0h left')
  })
  it('leaves out archived nodes and breaks ties by name', () => {
    const sessions = [at('1', 'c', NOW - 2 * D), at('2', 'b', NOW - 2 * D), at('3', 'a', NOW - 2 * D)]
    expect(suggest(sessions, archiveNode(nodes, 'a'), NOW).map(s => s.nodeId)).toEqual(['b', 'c'])
  })
  it('carries over the last setup, aim and next step', () => {
    const sessions = [
      at('1', 'a', NOW - 3 * D, {aimId: 'aim2'}),
      at('2', 'a', NOW - D, {aimId: 'aim1', tagIds: ['t'], nextStep: 'Finish chapter 4', config: {focus: 3000, rest: 600, cycles: 3}}),
    ]
    expect(suggest(sessions, nodes, NOW)[0]).toMatchObject({aimId: 'aim1', tagIds: ['t'], mode: 'pomodoro', focusMinutes: 50, breakMinutes: 10, cycles: 3, nextStep: 'Finish chapter 4'})
  })
  it('matches older sessions by name and uses their aim', () => {
    const legacy = {...at('1', 'a', NOW - D), nodeId: undefined, subject: 'alpha', aim: 'cfa l1', source: 'historical' as const}
    const s = suggest([legacy], nodes, NOW)
    expect(s[0]).toMatchObject({nodeId: 'a', aimId: 'aim1'})
  })
  it('cold start: newest topics and projects first', () => {
    const fresh = [node('x', 'Xylophone', 'topic', 5), node('p', 'Pong bot', 'project', 7), node('y', 'Yoga', 'subject', 9), node('z', 'Zed', 'aim', 10)]
    expect(suggest([], fresh, NOW).map(s => s.nodeId)).toEqual(['p', 'x'])
  })
  it('never suggests a field or subject, even with sessions recorded on it', () => {
    const areas = [node('f', 'Data Science', 'field'), node('s', 'Machine learning', 'subject'), node('t1', 'Ridge', 'topic')]
    const sessions = [{...at('1', 'a', NOW - H), nodeId: 's', subject: 'Machine learning'}, {...at('2', 'a', NOW - 2 * H), nodeId: 'f', subject: 'Data Science'}]
    expect(suggest(sessions, areas, NOW).map(s => s.nodeId)).toEqual(['t1'])
  })
  it('orders aims by last use and finds tags used with a node', () => {
    const sessions = [at('1', 'a', NOW - 3 * D, {aimId: 'aim1'}), at('2', 'a', NOW - D, {aimId: 'aim2', tagIds: ['t']})]
    expect(aimOptions(sessions, nodes).map(n => n.id)).toEqual(['aim2', 'aim1'])
    expect(tagsUsedWith('a', sessions, resolver(nodes))).toEqual(['t'])
  })
})
