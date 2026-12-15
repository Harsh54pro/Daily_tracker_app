import {totals, type Session} from './engine'
import {lowReasonText, sessionProductivity} from './insights'
import {indexNodes, pathText, type GraphNode} from './graph'

export function saveFile(name: string, data: string, type = 'application/json') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], {type}))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** True where the system share sheet can send files (most phones, some desktops). */
export function canShareFiles(): boolean {
  try { return !!navigator.canShare?.({files: [new File(['{}'], 'test.json', {type: 'application/json'})]}) } catch { return false }
}

/** Open the system share sheet with a file. Resolves false if the user cancels. */
export async function shareFile(name: string, data: string, type = 'application/json'): Promise<boolean> {
  try {
    await navigator.share({files: [new File([data], name, {type})], title: name})
    return true
  } catch (e) {
    if ((e as DOMException)?.name === 'AbortError') return false
    throw e
  }
}

const header = ['id', 'date', 'source', 'subject', 'project', 'aim', 'method', 'tags', 'gross_seconds', 'focus_seconds', 'distraction_seconds', 'break_seconds', 'focus_productivity', 'low_productivity_reason', 'secondary', 'notes', 'node_path', 'intention', 'next_step']

/** One quoted CSV row per completed session and secondary activity. */
export function sessionsCsv(sessions: Session[], nodes: GraphNode[] = []): string {
  const index = indexNodes(nodes)
  const rows = sessions.map(s => {
    const t = totals(s), p = sessionProductivity(s)
    return [s.id, s.date, s.source, s.subject, s.project, s.aim, s.method, s.tags.join('; '), t.gross, t.focus, t.distraction, t.breaks, p === null ? '' : p.toFixed(4), s.lowReason ? lowReasonText(s) : '', !!s.secondary, s.notes, s.nodeId ? pathText(s.nodeId, index, ' > ') : '', s.intention ?? '', s.nextStep ?? '']
  })
  return [header, ...rows].map(row => row.map(v => '"' + String(v ?? '').replaceAll('"', '""') + '"').join(',')).join('\r\n')
}
