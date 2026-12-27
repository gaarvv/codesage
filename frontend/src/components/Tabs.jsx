/** A row of tabs: [[id, name], …]. By default the large ones above a lesson, whose panel has the id "lesson". */
export default function Tabs({ tabs, open, onOpen, label, panel = 'lesson', className = 'big-tabs' }) {
  const move = e => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!step) return
    const to = tabs[(tabs.findIndex(t => t[0] === open) + step + tabs.length) % tabs.length][0]
    onOpen(to)
    document.getElementById(`tab-${to}`).focus()
  }
  return (
    <div className={className} role="tablist" aria-label={label}>
      {tabs.map(([id, name]) => <button key={id} role="tab" id={`tab-${id}`} aria-selected={open === id} aria-controls={panel} tabIndex={open === id ? 0 : -1} onClick={() => onOpen(id)} onKeyDown={move}>{name}</button>)}
    </div>
  )
}
