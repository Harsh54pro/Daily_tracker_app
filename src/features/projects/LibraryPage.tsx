import {useMemo, useState, type ReactNode} from 'react'
import {Archive, ArchiveRestore, Check, Link2, ChevronDown, ChevronRight, FolderInput, GitMerge, MoreHorizontal, Pencil, Plus, Search, Sparkles, Trash2, X} from 'lucide-react'
import {useApp} from '../../app/context'
import {Empty, Panel} from '../../components/ui'
import {NodePath, SameNameChoice} from '../../components/NodePicker'
import {
  applyProposals, archiveNode, createNode, isChildOf, linkProject, parentsOf, unlinkProject, deleteNode, duplicateGroups, isTreeKind, kindLabel, mergeNodes, moveNode, pathOf, pathText, proposeFromHistory, sameNameElsewhere,
  renameNode, restoreNode, rollup, searchNodes, setKind, treeKinds, type GraphNode, type NodeKind, type Proposal, type Usage,
} from '../../lib/graph'

const hrs = (sec = 0) => sec >= 360 ? `${(sec / 3600).toFixed(1)}h` : sec > 0 ? `${Math.round(sec / 60)}m` : '—'

/** Fields › Subjects › Topics (and Projects), the aims they serve, and tags: browse, organise, merge. */
export function LibraryPage() {
  const {store, graph, filters, go} = useApp()
  const nodes = store.nodes
  const usage = useMemo(() => rollup(store.sessions, nodes, graph.resolver), [store.sessions, nodes, graph.resolver])
  const proposals = useMemo(() => proposeFromHistory(store.sessions, nodes).filter(p => !p.exists), [store.sessions, nodes])
  const [q, setQ] = useState('')
  const [archived, setArchived] = useState(false)
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [building, setBuilding] = useState(false)
  const [adding, setAdding] = useState(false)

  const visible = (n: GraphNode) => !n.mergedInto && (archived || n.status === 'active')
  const byHours = (a: GraphNode, b: GraphNode) => (usage.get(b.id)?.total ?? 0) - (usage.get(a.id)?.total ?? 0) || a.name.localeCompare(b.name)
  const kidsOf = (id: string | undefined) => nodes.filter(n => isTreeKind(n.kind) && visible(n) && isChildOf(n, id)).sort(byHours)
  const hits = q.trim() ? searchNodes(q, nodes.filter(visible).map(n => ({...n, status: 'active' as const})), ['field', 'subject', 'topic', 'project', 'aim', 'tag'], 40, graph.resolver.index) : []
  const aims = nodes.filter(n => n.kind === 'aim' && visible(n)).sort(byHours)
  const tags = nodes.filter(n => n.kind === 'tag' && visible(n)).sort(byHours)
  const toggle = (set: Set<string>, id: string) => { const next = new Set(set); if (next.has(id)) next.delete(id); else next.add(id); return next }

  if (!nodes.length) return <>
    <Panel title="Organise what you work on" className="library-intro">
      <p>Group your work as <strong>Field › Subject › Topic</strong> (for example <em>Finance › Fixed Income › Duration</em>). Starting a session then takes one search or one tap, and hours add up through the tree. <strong>Aims</strong> (an exam, an internship) and <strong>tags</strong> sit alongside.</p>
      <p className="subtle">Nothing in your existing history is changed. Past sessions keep exactly what they recorded.</p>
      <div className="setting-actions start-actions">
        {proposals.length > 0 && <button className="button primary" onClick={() => setBuilding(true)}><Sparkles size={16}/>Build from my history</button>}
        <button className="button" onClick={() => graph.edit(ns => ['Study', 'Work', 'Health'].reduce((acc, name) => createNode(acc, {name, kind: 'field'}).nodes, ns))}>Start with three empty fields</button>
        <button className="button transparent" onClick={() => go('Focus')}>Create as I go</button>
      </div>
    </Panel>
    {building && <BuildDialog proposals={proposals} onClose={() => setBuilding(false)}/>}
  </>

  return <>
    <div className="filter-bar library-bar">
      <div className="search-box"><Search size={16}/><input aria-label="Search the library" placeholder="Search fields, subjects, topics, aims, tags…" value={q} onChange={e => setQ(e.target.value)}/></div>
      <label className="check-filter"><input type="checkbox" checked={archived} onChange={e => setArchived(e.target.checked)}/>Show archived</label>
      {proposals.length > 0 && <button className="button" onClick={() => setBuilding(true)}><Sparkles size={15}/>Add {proposals.length} from history</button>}
      <button className="button primary" onClick={() => setAdding(a => !a)}><Plus size={15}/>New</button>
    </div>
    {adding && <AddInline onDone={() => setAdding(false)}/>}
    {selected.size > 0 && <BulkBar ids={[...selected]} onDone={() => setSelected(new Set())}/>}
    {q.trim() ? <Panel title={`${hits.length} match${hits.length === 1 ? '' : 'es'}`}>
      <ul className="tree">{hits.map(h => <NodeRow key={h.node.id} node={nodes.find(n => n.id === h.node.id)!} usage={usage} depth={0} path={h.path} selected={selected} onSelect={id => setSelected(s => toggle(s, id))}/>)}</ul>
      {!hits.length && <Empty title="No matches" body="Try a shorter word, or create it from the New button."/>}
    </Panel> : <>
      <Panel title="Fields, subjects and topics" meta={<span className="badge">{nodes.filter(n => isTreeKind(n.kind) && visible(n)).length}</span>}>
        <p className="subtle library-hint">Hours include everything inside. A project in several areas counts fully in each. Older sessions count by matching their subject name. Tick items to move several at once.</p>
        <DuplicateNotice usage={usage}/>
        <ul className="tree">
          {kidsOf(undefined).map(n => <Branch key={n.id} node={n} depth={0} usage={usage} kidsOf={kidsOf} open={open} setOpen={id => setOpen(s => toggle(s, id))} selected={selected} onSelect={id => setSelected(s => toggle(s, id))}/>)}
        </ul>
      </Panel>
      <div className="analytics-grid">
        <Panel title="Aims" meta={<span className="badge">{aims.length}</span>}>
          <p className="subtle library-hint">What the work is for. Archive finished ones (a past exam) to keep the list short.</p>
          <ul className="tree">{aims.map(n => <NodeRow key={n.id} node={n} usage={usage} depth={0} selected={selected} onSelect={undefined}/>)}</ul>
          {!aims.length && <p className="subtle">Pick or create one under “For” when you start a session.</p>}
        </Panel>
        <Panel title="Tags" meta={<span className="badge">{tags.length}</span>}>
          <div className="tag-cloud">{tags.map(t => <button className="tag" key={t.id} onClick={() => { filters.setSearch(t.name); go('History') }}>#{t.name}</button>)}</div>
          {!tags.length && <p className="subtle">Add tags under “Tags and intention” when you start a session.</p>}
          {tags.length > 0 && <ul className="tree tag-rows">{tags.map(n => <NodeRow key={n.id} node={n} usage={usage} depth={0} selected={selected} onSelect={undefined}/>)}</ul>}
        </Panel>
      </div>
    </>}
    {building && <BuildDialog proposals={proposals} onClose={() => setBuilding(false)}/>}
  </>
}

function Branch({node, under, depth, usage, kidsOf, open, setOpen, selected, onSelect}: {
  node: GraphNode; under?: string; depth: number; usage: Map<string, Usage>; kidsOf: (id?: string) => GraphNode[]
  open: Set<string>; setOpen: (id: string) => void; selected: Set<string>; onSelect: (id: string) => void
}) {
  const kids = kidsOf(node.id), isOpen = open.has(node.id)
  return <>
    <NodeRow node={node} under={under} usage={usage} depth={depth} selected={selected} onSelect={onSelect}
      toggle={kids.length ? <button className="icon-btn twisty" aria-expanded={isOpen} aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${node.name}`} onClick={() => setOpen(node.id)}>{isOpen ? <ChevronDown size={16}/> : <ChevronRight size={16}/>}</button> : <span className="twisty"/>}/>
    {isOpen && kids.map(k => <Branch key={k.id} node={k} under={node.id} depth={depth + 1} usage={usage} kidsOf={kidsOf} open={open} setOpen={setOpen} selected={selected} onSelect={onSelect}/>)}
  </>
}

type Mode = 'menu' | 'rename' | 'move' | 'merge' | 'add' | 'areas' | null

function NodeRow({node, under, usage, depth, toggle, path, selected, onSelect}: {
  node: GraphNode; under?: string; usage: Map<string, Usage>; depth: number; toggle?: ReactNode; path?: string; selected: Set<string>; onSelect?: (id: string) => void
}) {
  const {store, update, graph, notify} = useApp()
  const [mode, setMode] = useState<Mode>(null)
  const [name, setName] = useState(node.name)
  const [find, setFind] = useState('')
  const u = usage.get(node.id), tree = isTreeKind(node.kind), used = (u?.sessions ?? 0) > 0
  const kinds: readonly NodeKind[] = tree ? treeKinds : [node.kind]
  const targets = searchNodes(find, store.nodes, kinds, 6, graph.resolver.index).filter(h => h.node.id !== node.id)
  const close = () => { setMode(null); setFind('') }
  const run = (fn: (ns: GraphNode[]) => GraphNode[], msg: string) => { if (graph.edit(fn, msg)) close() }
  const index = graph.resolver.index
  const areas = parentsOf(node), elsewhere = areas.filter(a => a !== under).map(a => index.get(a)?.name).filter(Boolean)
  const areaHits = searchNodes(find, store.nodes, ['field', 'subject', 'topic'], 6, index).filter(h => !areas.includes(h.node.id))
  function remove() {
    if (used) return
    if (!confirm(`Delete “${node.name}”? Anything inside moves up a level.`)) return
    try {
      const next = deleteNode(store.nodes, node.id, used)
      update(s => ({...s, nodes: next, tombstones: {...s.tombstones, [node.id]: Date.now()}}))
      notify(`Deleted “${node.name}”`)
    } catch (e) { alert(e instanceof Error ? e.message : String(e)) }
  }
  return <li className={`tree-row${node.status === 'archived' ? ' archived' : ''}`} style={{['--depth' as string]: depth}}>
    <div className="tree-line">
      {toggle}
      {onSelect && tree && <input type="checkbox" aria-label={`Select ${node.name}`} checked={selected.has(node.id)} onChange={() => onSelect(node.id)}/>}
      <span className={`kind-dot ${node.kind}`} aria-hidden="true"/>
      <span className="tree-name"><strong>{node.name}</strong><small>{kindLabel[node.kind]}{node.status === 'archived' ? ' · archived' : ''}{path && path !== node.name ? ` · ${path}` : ''}{node.kind === 'project' && elsewhere.length > 0 ? ` · also in ${elsewhere.join(', ')}` : ''}</small></span>
      <span className="tree-hours" title={`${u?.totalSessions ?? 0} sessions`}>{hrs(u?.total)}<small>{u?.totalSessions ?? 0}</small></span>
      <button className="icon-btn" aria-label={`Actions for ${node.name}`} aria-expanded={!!mode} onClick={() => setMode(mode ? null : 'menu')}>{mode ? <X size={16}/> : <MoreHorizontal size={16}/>}</button>
    </div>
    {mode === 'menu' && <div className="row-actions">
      <button onClick={() => { setName(node.name); setMode('rename') }}><Pencil size={14}/>Rename</button>
      {tree && <button onClick={() => setMode('add')}><Plus size={14}/>Add inside</button>}
      {node.kind === 'project' ? <button onClick={() => setMode('areas')}><Link2 size={14}/>Areas ({areas.length})</button>
        : tree && <button onClick={() => setMode('move')}><FolderInput size={14}/>Move</button>}
      <button onClick={() => setMode('merge')}><GitMerge size={14}/>Merge into…</button>
      {node.status === 'active'
        ? <button onClick={() => run(ns => archiveNode(ns, node.id), `Archived “${node.name}”`)}><Archive size={14}/>Archive</button>
        : <button onClick={() => run(ns => restoreNode(ns, node.id), `Restored “${node.name}”`)}><ArchiveRestore size={14}/>Restore</button>}
      <button className="danger" disabled={used} title={used ? 'Sessions are recorded on this; archive it instead' : undefined} onClick={remove}><Trash2 size={14}/>Delete</button>
      {tree && <div className="kind-chips" role="radiogroup" aria-label="Type">{treeKinds.map(k => <button key={k} role="radio" aria-checked={node.kind === k} className={node.kind === k ? 'chosen' : ''} onClick={() => run(ns => setKind(ns, node.id, k), `“${node.name}” is now a ${kindLabel[k].toLowerCase()}`)}>{kindLabel[k]}</button>)}</div>}
    </div>}
    {mode === 'rename' && <form className="row-form" onSubmit={e => { e.preventDefault(); run(ns => renameNode(ns, node.id, name), `Renamed to “${name.trim()}”`) }}>
      <input autoFocus aria-label="New name" value={name} maxLength={80} onChange={e => setName(e.target.value)}/>
      <button className="button primary"><Check size={15}/>Save</button>
      <small className="subtle">Past sessions keep the name they were recorded with.</small>
    </form>}
    {mode === 'add' && <AddInline parent={node} onDone={close}/>}
    {mode === 'areas' && <div className="row-form column">
      <p className="subtle">Areas <strong>{node.name}</strong> belongs to. Its hours count fully in each of them and everything above.</p>
      <ul className="area-list">
        {areas.map(a => <li key={a}><NodePath id={a}/><button className="text-button" onClick={() => run(ns => unlinkProject(ns, node.id, a), `Removed “${node.name}” from ${index.get(a)?.name ?? 'that area'}`)}>Remove</button></li>)}
        {!areas.length && <li className="subtle">Not in any area yet.</li>}
      </ul>
      <div className="search-box"><Search size={14}/><input autoFocus aria-label="Add an area" placeholder="Add an area: search a field, subject or topic…" value={find} onChange={e => setFind(e.target.value)}/></div>
      <div className="parent-hits">{areaHits.map(h => <button key={h.node.id} onClick={() => { if (graph.edit(ns => linkProject(ns, node.id, h.node.id), `“${node.name}” now also counts in ${h.node.name}`)) setFind('') }}>{h.path}</button>)}</div>
    </div>}
    {(mode === 'move' || mode === 'merge') && <div className="row-form column">
      <p className="subtle">{mode === 'move' ? <>Move <strong>{node.name}</strong> and everything inside it under…</> : <>Merge <strong>{node.name}</strong> into… Its sessions and contents will count toward the one you pick; past sessions are not edited.</>}</p>
      <div className="search-box"><Search size={14}/><input autoFocus aria-label={mode === 'move' ? 'Find the new parent' : 'Find the item to merge into'} placeholder="Search…" value={find} onChange={e => setFind(e.target.value)}/></div>
      <div className="parent-hits">
        {mode === 'move' && node.parentId && node.kind !== 'topic' && <button onClick={() => run(ns => moveNode(ns, node.id, undefined), `Moved “${node.name}” to the top level`)}>Top level</button>}
        {targets.map(h => <button key={h.node.id} onClick={() => run(ns => mode === 'move' ? moveNode(ns, node.id, h.node.id) : mergeNodes(ns, node.id, h.node.id),
          mode === 'move' ? `Moved “${node.name}” into ${h.node.name}` : `Merged “${node.name}” into ${h.node.name}`)}>{h.path}</button>)}
      </div>
    </div>}
  </li>
}

/** Create a node at the top level or inside `parent`. */
function AddInline({parent, onDone}: {parent?: GraphNode; onDone: () => void}) {
  const {store, graph} = useApp()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<NodeKind>(!parent ? 'field' : parent.kind === 'field' ? 'subject' : 'topic')
  const [clash, setClash] = useState<GraphNode[]>([])
  // Topics always sit inside something; at the top level you can add fields, subjects, projects, aims and tags.
  const kinds: readonly NodeKind[] = parent ? treeKinds : ['field', 'subject', 'project', 'aim', 'tag']
  const add = (anyway = false) => {
    const others = anyway ? [] : sameNameElsewhere(store.nodes, name, kind, parent?.id)
    if (others.length) { setClash(others); return }
    if (graph.add({name, kind, parentId: parent?.id})) { setName(''); onDone() }
  }
  if (clash.length) return <div className="row-form column add-inline">
    <SameNameChoice name={name} matches={clash} parentId={parent?.id} onChosen={onDone} onCreateAnyway={() => { setClash([]); add(true) }} onBack={() => setClash([])}/>
  </div>
  return <form className="row-form column add-inline" onSubmit={e => { e.preventDefault(); add() }}>
    <p className="subtle">{parent ? <>New inside <NodePath id={parent.id}/></> : 'New item'}</p>
    <div className="kind-chips" role="radiogroup" aria-label="Type">{kinds.map(k => <button type="button" key={k} role="radio" aria-checked={kind === k} className={kind === k ? 'chosen' : ''} onClick={() => setKind(k)}>{kindLabel[k]}</button>)}</div>
    <div className="row-inline"><input autoFocus aria-label="Name" placeholder={kind === 'field' ? 'e.g. Finance' : kind === 'subject' ? 'e.g. Fixed Income' : kind === 'topic' ? 'e.g. Duration and convexity' : kind === 'aim' ? 'e.g. CFA Level 2' : kind === 'tag' ? 'e.g. revision' : 'e.g. Mini vLLM'} value={name} maxLength={80} onChange={e => setName(e.target.value)}/>
      <button className="button primary" disabled={!name.trim()}><Plus size={15}/>Add</button><button type="button" className="button" onClick={onDone}>Cancel</button></div>
  </form>
}

const DISMISSED = 'library-dismissed-duplicates'

/** Items that share a name split their hours. Offer to merge each group into the one you pick; the others keep pointing at it. */
function DuplicateNotice({usage}: {usage: Map<string, Usage>}) {
  const {store, graph} = useApp()
  const index = graph.resolver.index
  const [dismissed, setDismissed] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(DISMISSED) ?? '[]') as string[] } catch { return [] } })
  const groups = useMemo(() => duplicateGroups(store.nodes), [store.nodes])
    .map(g => ({key: g.map(n => n.id).sort().join('+'), nodes: [...g].sort((a, b) => pathOf(b.id, index).length - pathOf(a.id, index).length)}))
    .filter(g => !dismissed.includes(g.key))
  if (!groups.length) return null
  const dismiss = (key: string) => { const next = [...dismissed, key]; setDismissed(next); localStorage.setItem(DISMISSED, JSON.stringify(next)) }
  const keep = (group: GraphNode[], target: GraphNode) =>
    graph.edit(ns => group.filter(n => n.id !== target.id).reduce((acc, n) => mergeNodes(acc, n.id, target.id), ns), `Merged into ${pathText(target.id, index)}. Its hours now count there.`)
  return <div className="dup-notice" role="region" aria-label="Possible duplicates">
    {groups.map(({key, nodes}) => <div key={key} className="dup-group">
      <p><strong>“{nodes[0].name}” appears {nodes.length} times</strong>, so its hours are split. Keep one; the others merge into it with their sessions.</p>
      <ul>{nodes.map(n => <li key={n.id}>
        <span className="node-line"><span className={`kind-dot ${n.kind}`} aria-hidden="true"/><NodePath id={n.id}/><small>{hrs(usage.get(n.id)?.own)} · {usage.get(n.id)?.sessions ?? 0} session{usage.get(n.id)?.sessions === 1 ? '' : 's'}</small></span>
        <button className="button" onClick={() => keep(nodes, n)}>Keep this one</button>
      </li>)}</ul>
      <button className="text-button" onClick={() => dismiss(key)}>They’re different, leave them</button>
    </div>)}
  </div>
}

/** Move several selected tree nodes under one parent. */
function BulkBar({ids, onDone}: {ids: string[]; onDone: () => void}) {
  const {store, graph} = useApp()
  const [find, setFind] = useState('')
  const hits = searchNodes(find, store.nodes, treeKinds, 6, graph.resolver.index).filter(h => !ids.includes(h.node.id))
  const moveAll = (parentId: string | undefined, label: string) => {
    if (graph.edit(ns => ids.reduce((acc, id) => moveNode(acc, id, parentId), ns), `Moved ${ids.length} into ${label}`)) { setFind(''); onDone() }
  }
  return <div className="bulk-bar" role="region" aria-label="Selected items">
    <strong>{ids.length} selected</strong>
    <div className="search-box"><FolderInput size={15}/><input aria-label="Move selected under" placeholder="Move them into… (search a field or subject)" value={find} onChange={e => setFind(e.target.value)}/></div>
    <div className="parent-hits">{hits.map(h => <button key={h.node.id} onClick={() => moveAll(h.node.id, h.node.name)}>{h.path}</button>)}{find && !hits.length && <span className="subtle">No match. Create the field first with New.</span>}</div>
    <button className="button transparent" onClick={() => moveAll(undefined, 'the top level')}>Top level</button>
    <button className="icon-btn" aria-label="Clear selection" onClick={onDone}><X size={16}/></button>
  </div>
}

/** Preview of what history would add. Nothing is written until Apply; sessions are only read. */
function BuildDialog({proposals, onClose}: {proposals: Proposal[]; onClose: () => void}) {
  const {graph, notify} = useApp()
  const [off, setOff] = useState<Set<string>>(new Set())
  const groups = (['subject', 'project', 'aim', 'tag'] as const).map(k => [k, proposals.filter(p => p.kind === k)] as const).filter(([, list]) => list.length)
  const chosen = proposals.filter(p => !off.has(p.id))
  const merged = proposals.filter(p => p.variants.length > 1).length
  function apply() {
    if (graph.edit(ns => applyProposals(ns, chosen))) { notify(`Added ${chosen.length} items. Organise subjects into fields from the Library.`); onClose() }
  }
  return <div className="modal-backdrop" onClick={onClose}>
    <section className="modal import-modal" role="dialog" aria-modal="true" aria-labelledby="build-title" onClick={e => e.stopPropagation()}>
      <div className="panel-heading"><h2 id="build-title">Build from your history</h2><button className="icon-btn" aria-label="Close" onClick={onClose}><X size={19}/></button></div>
      <p>Your past sessions are only read. They keep exactly what they recorded.</p>
      <div className="mini-stats">
        {groups.map(([k, list]) => <div key={k}><strong>{list.length}</strong><span>{kindLabel[k].toLowerCase()}{list.length === 1 ? '' : 's'}</span></div>)}
        {merged > 0 && <div><strong>{merged}</strong><span>spellings combined</span></div>}
      </div>
      <p className="subtle">Everything starts at the top level. Afterwards, create a few fields (say <em>Finance</em>, <em>Economics</em>) and tick subjects to move them in. Untick anything you don’t want.</p>
      <div className="proposal-list">
        {groups.map(([k, list]) => <details key={k} open={k !== 'tag'}>
          <summary>{kindLabel[k]}s · {list.length}<button type="button" className="text-button" onClick={e => { e.preventDefault(); setOff(s => { const n = new Set(s); const allOff = list.every(p => n.has(p.id)); list.forEach(p => allOff ? n.delete(p.id) : n.add(p.id)); return n }) }}>Toggle all</button></summary>
          <ul>{list.map(p => <li key={p.id}><label className="check-filter">
            <input type="checkbox" checked={!off.has(p.id)} onChange={() => setOff(s => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n })}/>
            <span><strong>{p.name}</strong> <small className="subtle">{p.sessions} session{p.sessions === 1 ? '' : 's'}{p.variants.length > 1 ? ` · also ${p.variants.slice(1).map(v => `“${v}”`).join(', ')}` : ''}</small></span>
          </label></li>)}</ul>
        </details>)}
      </div>
      <div className="detail-actions">
        <button className="button" onClick={onClose}>Cancel</button>
        <button className="button primary" disabled={!chosen.length} onClick={apply}><Check size={17}/>Add {chosen.length} items</button>
      </div>
    </section>
  </div>
}

