import {useId, useMemo, useRef, useState, type KeyboardEvent} from 'react'
import {ChevronRight, CornerDownLeft, FolderOpen, Plus, Search, X} from 'lucide-react'
import {useApp} from '../app/context'
import {children, isSessionKind, kindLabel, moveNode, pathOf, pathText, sameNameElsewhere, searchNodes, sessionKinds, treeKinds, type GraphNode, type NodeKind, type TreeKind} from '../lib/graph'
import type {Suggestion} from '../lib/suggest'

/** Breadcrumb for a node: Finance › Equity › DCF. */
export function NodePath({id, fallback}: {id?: string; fallback?: string}) {
  const {graph} = useApp()
  const path = pathOf(id, graph.resolver.index)
  if (!path.length) return <span className="node-path">{fallback}</span>
  return <span className="node-path">{path.map((n, i) => <span key={n.id}>{i > 0 && <ChevronRight size={12} aria-hidden="true"/>}<span className={i === path.length - 1 ? 'leaf' : ''}>{n.name}</span></span>)}</span>
}

/** Fields and subjects are areas: they can be opened in the picker but never picked for a session. */
const areaKinds = ['field', 'subject'] as const

interface Option {key: string; label: string; detail?: string; run: () => void; create?: boolean; area?: boolean}
type SessionKind = typeof sessionKinds[number]

/**
 * "What are you working on?" One search box with type-ahead, ranked suggestions, a drill-down browser
 * (Field › Subject › Topic), and inline creation of anything missing. Only a topic or a project can be
 * picked: you study one topic or work on one project at a time. Fields and subjects open like folders.
 */
export function NodePicker({onPick, suggestions = [], autoFocus = false}: {onPick: (id: string, s?: Suggestion) => void; suggestions?: Suggestion[]; autoFocus?: boolean}) {
  const {store, graph, go} = useApp()
  const index = graph.resolver.index
  const [q, setQ] = useState('')
  const [browse, setBrowse] = useState<string | undefined>()
  const [creating, setCreating] = useState<{name: string; kind: SessionKind; parentId?: string} | null>(null)
  const [active, setActive] = useState(0)
  const [showAll, setShowAll] = useState(false)
  const listId = useId(), input = useRef<HTMLInputElement>(null)
  const nodes = store.nodes
  const browseNode = browse ? index.get(browse) : undefined

  const hits = useMemo(() => searchNodes(q, nodes, sessionKinds, 8, index), [q, nodes, index])
  const areaHits = useMemo(() => searchNodes(q, nodes, areaKinds, 3, index), [q, nodes, index])
  const pick = (id: string, s?: Suggestion) => { setQ(''); setCreating(null); onPick(id, s) }
  const open = (id: string | undefined) => { setQ(''); setBrowse(id); setShowAll(false); setActive(0) }
  const startCreate = (name: string) => setCreating({name: name.trim(), kind: 'topic', parentId: browse})

  const options: Option[] = q.trim()
    ? [
      ...hits.map(h => ({key: h.node.id, label: h.node.name, detail: [kindLabel[h.node.kind], h.path.split(' › ').slice(0, -1).join(' › ')].filter(Boolean).join(' · '), run: () => pick(h.node.id)})),
      ...(hits.some(h => h.node.name.toLowerCase() === q.trim().toLowerCase()) ? [] : [{key: 'create', label: `Create “${q.trim()}”`, detail: browseNode ? `new topic or project inside ${browseNode.name}` : 'new topic or project', run: () => startCreate(q), create: true}]),
      ...areaHits.map(h => ({key: 'open:' + h.node.id, label: `Open ${h.node.name}`, detail: `${kindLabel[h.node.kind]} · choose a topic or project inside`, run: () => open(h.node.id), area: true})),
    ]
    : suggestions.map(s => ({key: 's:' + s.nodeId, label: index.get(s.nodeId)?.name ?? '', detail: [pathText(s.nodeId, index).split(' › ').slice(0, -1).join(' › '), s.reasons[0]].filter(Boolean).join(' · '), run: () => pick(s.nodeId, s)}))

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(options.length - 1, i + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(0, i - 1)) }
    else if (e.key === 'Enter' && options[active]) { e.preventDefault(); options[active].run() }
    else if (e.key === 'Escape' && q) { e.stopPropagation(); setQ('') }
  }

  if (creating) return <CreateNode draft={creating} onCancel={() => setCreating(null)} onCreated={id => { setBrowse(undefined); pick(id) }}/>

  // Fields first, then A–Z; long levels show the first 12 until asked.
  const allKids = children(browse, nodes).sort((a, b) => Number(b.kind === 'field') - Number(a.kind === 'field') || a.name.localeCompare(b.name))
  const kids = showAll ? allKids : allKids.slice(0, 12)
  return <div className="node-picker">
    <div className="search-box picker-search">
      <Search size={16}/>
      <input ref={input} autoFocus={autoFocus} role="combobox" aria-expanded={options.length > 0} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={options[active] ? `${listId}-${active}` : undefined} aria-label="What are you working on?"
        placeholder="What are you working on?" value={q} onChange={e => { setQ(e.target.value); setActive(0) }} onKeyDown={onKey} maxLength={80}/>
      {q && <button type="button" className="icon-btn" aria-label="Clear search" onClick={() => { setQ(''); input.current?.focus() }}><X size={15}/></button>}
    </div>
    {options.length > 0 && <>
      {!q.trim() && <h4 className="picker-label">Suggested</h4>}
      <ul className="picker-options" role="listbox" id={listId} aria-label={q ? 'Matches' : 'Suggestions'}>
        {options.map((o, i) => <li key={o.key} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
          <button type="button" className={`${o.create ? 'create' : ''}${i === active ? ' active' : ''}`} onMouseEnter={() => setActive(i)} onClick={o.run}>
            {o.create && <Plus size={15}/>}{o.area && <FolderOpen size={15}/>}
            <span><strong>{o.label}</strong>{o.detail && <small>{o.detail}</small>}</span>
            {i === active && <CornerDownLeft size={13} className="enter-hint" aria-hidden="true"/>}
          </button>
        </li>)}
      </ul>
    </>}
    {!q.trim() && <div className="picker-browse">
      <div className="picker-crumbs" aria-label="Browse location">
        <button type="button" onClick={() => open(undefined)} className={browse ? '' : 'here'}>Browse all</button>
        {pathOf(browse, index).map(n => <span key={n.id}><ChevronRight size={12} aria-hidden="true"/><button type="button" className={n.id === browse ? 'here' : ''} onClick={() => open(n.id)}>{n.name}</button></span>)}
      </div>
      <ul className="picker-tree">
        {browseNode && isSessionKind(browseNode.kind) && <li><button type="button" className="use-this" onClick={() => pick(browseNode.id)}>Work on <strong>{browseNode.name}</strong> itself</button></li>}
        {kids.map(n => { const deeper = children(n.id, nodes).length > 0, pickable = isSessionKind(n.kind)
          return <li key={n.id} className={pickable ? '' : 'area-row'}>
            <button type="button" className="tree-pick" onClick={() => pickable ? pick(n.id) : open(n.id)} aria-label={pickable ? undefined : `Open ${n.name}`}>
              <span className={`kind-dot ${n.kind}`} aria-hidden="true"/><span>{n.name}</span><small>{kindLabel[n.kind]}</small>{!pickable && <ChevronRight size={16} aria-hidden="true"/>}
            </button>
            {pickable && deeper && <button type="button" className="icon-btn drill" aria-label={`Open ${n.name}`} onClick={() => open(n.id)}><ChevronRight size={17}/></button>}
          </li> })}
        {allKids.length > kids.length && <li><button type="button" className="use-this" onClick={() => setShowAll(true)}>Show all {allKids.length}</button></li>}
        {!kids.length && <li className="picker-empty">{browse ? 'Nothing inside yet. Type a topic or project name above to add it here.' : <>Nothing here yet. Type what you’re working on to create it{store.sessions.length > 0 && <>, or <button type="button" className="text-button" onClick={() => go('Library')}>build it from your history</button></>}.</>}</li>}
      </ul>
    </div>}
  </div>
}

/** Inline form for a new node: its kind and where it goes. */
function CreateNode({draft, onCancel, onCreated}: {draft: {name: string; kind: SessionKind; parentId?: string}; onCancel: () => void; onCreated: (id: string) => void}) {
  const {store, graph} = useApp()
  const [name, setName] = useState(draft.name)
  const [kind, setKind] = useState<SessionKind>(draft.kind)
  const [parentId, setParentId] = useState(draft.parentId)
  const [findParent, setFindParent] = useState('')
  const [clash, setClash] = useState<GraphNode[]>([])
  const parentHits = searchNodes(findParent, store.nodes, treeKinds, 5, graph.resolver.index)
  const create = (anyway = false) => {
    const others = anyway ? [] : sameNameElsewhere(store.nodes, name, kind, parentId)
    if (others.length) { setClash(others); return }
    const n = graph.add({name, kind, parentId}); if (n) onCreated(n.id)
  }
  if (clash.length) return <SameNameChoice name={name} matches={clash} parentId={parentId} canUse onChosen={onCreated} onCreateAnyway={() => { setClash([]); create(true) }} onBack={() => setClash([])}/>
  return <div className="create-node" role="group" aria-label="Create a new item">
    <label className="field"><span>Name</span><input autoFocus value={name} maxLength={80} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); create() } }}/></label>
    <div className="field"><span>It is a…</span>
      <div className="kind-chips" role="radiogroup" aria-label="Type">
        {sessionKinds.map(k => <button type="button" key={k} role="radio" aria-checked={kind === k} className={kind === k ? 'chosen' : ''} onClick={() => setKind(k)}>{kindLabel[k]}</button>)}
      </div>
      <small className="subtle">{kind === 'topic' ? 'Something you study, inside a subject.' : 'Something you build. Add more areas it belongs to from the Library.'}</small>
    </div>
    <div className="field"><span>{kind === 'project' ? 'Main area' : 'Inside'}</span>
      <div className="parent-line">{parentId ? <NodePath id={parentId}/> : <span className="subtle">{kind === 'topic' ? 'Choose a subject (or field, topic, project) below' : 'Top level'}</span>}{parentId && kind !== 'topic' && <button type="button" className="text-button" onClick={() => setParentId(undefined)}>Make top level</button>}</div>
      <div className="search-box"><Search size={14}/><input aria-label="Find a parent" placeholder="Put it inside… (search)" value={findParent} onChange={e => setFindParent(e.target.value)}/></div>
      {parentHits.length > 0 && <div className="parent-hits">{parentHits.map(h => <button type="button" key={h.node.id} onClick={() => { setParentId(h.node.id); setFindParent('') }}>{h.path}</button>)}</div>}
    </div>
    <div className="create-actions"><button type="button" className="button" onClick={onCancel}>Back</button><button type="button" className="button primary" onClick={() => create()} disabled={!name.trim() || (kind === 'topic' && !parentId)} title={kind === 'topic' && !parentId ? 'Choose where the topic belongs' : undefined}><Plus size={15}/>Create and select</button></div>
  </div>
}

/**
 * Shown instead of creating a second item with a name that already exists elsewhere in the tree.
 * Moving the existing one keeps all its sessions together; a separate copy is still allowed (e.g. "Introduction" in two subjects).
 */
export function SameNameChoice({name, matches, parentId, canUse, onChosen, onCreateAnyway, onBack}: {
  name: string; matches: GraphNode[]; parentId?: string; canUse?: boolean
  onChosen: (id: string) => void; onCreateAnyway: () => void; onBack: () => void
}) {
  const {graph} = useApp()
  const index = graph.resolver.index
  const where = parentId ? pathText(parentId, index) : 'the top level'
  return <div className="same-name" role="alertdialog" aria-labelledby="same-name-title">
    <p id="same-name-title"><strong>“{name.trim()}” already exists.</strong> A second one would split its hours. Use the existing one instead?</p>
    <ul>{matches.map(m => <li key={m.id}>
      <span className="node-line"><span className={`kind-dot ${m.kind}`} aria-hidden="true"/><NodePath id={m.id}/></span>
      <span className="same-name-actions">
        <button type="button" className="button primary" onClick={() => { if (graph.edit(ns => moveNode(ns, m.id, parentId), `Moved “${m.name}” into ${where}`)) onChosen(m.id) }}>Move it into {parentId ? index.get(parentId)?.name : 'the top level'}</button>
        {canUse && isSessionKind(m.kind) && <button type="button" className="button" onClick={() => onChosen(m.id)}>Use it where it is</button>}
      </span>
    </li>)}</ul>
    <div className="create-actions"><button type="button" className="button transparent" onClick={onBack}>Back</button><button type="button" className="button" onClick={onCreateAnyway}>Create a separate one</button></div>
  </div>
}

/**
 * Aims (one) or tags (several): recent choices as chips, plus a search that can create.
 * `quick` lists the ids to offer first.
 */
export function ChipPicker({kind, selected, onChange, quick, label}: {kind: Extract<NodeKind, 'aim' | 'tag'>; selected: string[]; onChange: (ids: string[]) => void; quick: string[]; label: string}) {
  const {store, graph} = useApp()
  const index = graph.resolver.index
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const multi = kind === 'tag'
  const toggle = (id: string) => { onChange(selected.includes(id) ? selected.filter(x => x !== id) : multi ? [...selected, id] : [id]); setQ(''); if (!multi) setOpen(false) }
  const hits = searchNodes(q, store.nodes, [kind], 6, index)
  const exact = hits.some(h => h.node.name.toLowerCase() === q.trim().toLowerCase())
  const shown = [...new Set([...selected, ...quick])].filter(id => index.get(id)).slice(0, multi ? 8 : 5)
  return <div className="chip-picker" role="group" aria-label={label}>
    <div className="chips">
      {!multi && <button type="button" className={`chip${selected.length ? '' : ' chosen'}`} aria-pressed={!selected.length} onClick={() => onChange([])}>None</button>}
      {shown.map(id => <button type="button" key={id} className={`chip${selected.includes(id) ? ' chosen' : ''}`} aria-pressed={selected.includes(id)} onClick={() => toggle(id)}>
        {multi && '#'}{index.get(id)!.name}{multi && selected.includes(id) && <X size={12}/>}
      </button>)}
      <button type="button" className="chip add" aria-expanded={open} onClick={() => setOpen(o => !o)}><Plus size={13}/>{open ? 'Close' : multi ? 'Tag' : 'Other'}</button>
    </div>
    {open && <div className="chip-search">
      <div className="search-box"><Search size={14}/><input autoFocus aria-label={`Find or add ${kind === 'aim' ? 'an aim' : 'a tag'}`} placeholder={kind === 'aim' ? 'Find or add an aim (an exam, a project…)' : 'Find or add a tag'} value={q} maxLength={80}
        onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (hits[0] && exact) toggle(hits[0].node.id); else if (q.trim()) { const n = graph.add({name: q, kind}); if (n) toggle(n.id) } } }}/></div>
      <div className="chips">
        {hits.map(h => <button type="button" key={h.node.id} className={`chip${selected.includes(h.node.id) ? ' chosen' : ''}`} onClick={() => toggle(h.node.id)}>{h.node.name}</button>)}
        {q.trim() && !exact && <button type="button" className="chip create" onClick={() => { const n = graph.add({name: q, kind}); if (n) toggle(n.id) }}><Plus size={13}/>Create “{q.trim()}”</button>}
        {!q.trim() && !multi && store.nodes.filter(n => n.kind === 'aim' && n.status === 'active' && !n.mergedInto && !shown.includes(n.id)).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 30)
          .map(n => <button type="button" key={n.id} className="chip" onClick={() => toggle(n.id)}>{n.name}</button>)}
      </div>
    </div>}
  </div>
}

