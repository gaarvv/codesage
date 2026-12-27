import { useEffect, useRef, useState } from 'react'
import { Cross } from './Icons.jsx'

/** The project's files, as tabs above the editor. Whatever is inside stands at the right end. */
export default function FileTabs({ files, open, onOpen, onAdd, onRemove, fixed, marked, ending, children }) {
  const [name, setName] = useState(null)
  const wanted = (name ?? '').trim().replace(new RegExp(`(\\${ending})?$`), ending)
  const wrong = name !== null && (!/^[A-Za-z][\w-]*(\/[A-Za-z][\w-]*)*\.\w+$/.test(wanted) ? 'Use letters and numbers only.' : files.includes(wanted) ? 'You already have that file.' : null)
  const list = useRef(null)
  useEffect(() => { // Brings the open tab into view, without moving the page.
    const tab = list.current?.querySelector('[data-on]')
    if (!tab) return
    const { scrollLeft: from, clientWidth: width } = list.current
    if (tab.offsetLeft < from || tab.offsetLeft + tab.offsetWidth > from + width) list.current.scrollTo({ left: tab.offsetLeft - 40 })
  }, [open])
  const add = e => {
    e.preventDefault()
    if (wrong) return
    onAdd(wanted)
    setName(null)
  }
  return (
    <div className="files">
      <div className="files-list" ref={list} role="group" aria-label="Your files">
        {files.map(f => (
          <span key={f} className="files-tab" data-on={f === open || undefined} data-marked={f === marked || undefined}>
            <button aria-pressed={f === open} onClick={() => onOpen(f)}>{f}</button>
            {f === open && !fixed.includes(f) && <button className="files-drop" aria-label={`Delete ${f}`} onClick={() => onRemove(f)}><Cross size={15} /></button>}
          </span>
        ))}
        {name === null && <button className="files-new" onClick={() => setName('')}>New file</button>}
      </div>
      {children}
      {name !== null && (
        <form className="files-form" onSubmit={add}>
          <label>File name <input autoFocus value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Escape' && setName(null)} maxLength={60} placeholder={`Something${ending}`} /></label>
          <button className="btn btn-quiet" disabled={Boolean(wrong)}>Add</button>
          <button type="button" className="btn btn-quiet" onClick={() => setName(null)}>Cancel</button>
          {name.trim() && wrong && <p role="alert">{wrong}</p>}
        </form>
      )}
    </div>
  )
}
