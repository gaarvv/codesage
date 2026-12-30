import { useEffect, useRef, useState } from 'react'
import { Cross } from './Icons.jsx'

const folderOf = file => file.split('/')[0]
const endingOf = file => /\.\w+$/.exec(file)?.[0]

/** The project's files, as tabs above the editor. With several services, only the files of one of them can be seen at a time. What's inside stands at the right end. */
export default function FileTabs({ files: all, services, open, onOpen, onAdd, onRemove, fixed, marked, ending, children }) {
  const [name, setName] = useState(null)
  const at = services && folderOf(open)
  const files = services ? all.filter(f => folderOf(f) === at) : all
  const short = f => (services ? f.slice(at.length + 1) : f)
  const [last, setLast] = useState({}) // the file that was open in each service
  // A name without an ending gets the usual one. If there are scripts for the database already, there can be more of them.
  const typed = `${services ? `${at}/` : ''}${(name ?? '').trim()}`
  const wanted = [ending, ...all.map(endingOf)].includes(endingOf(typed)) ? typed : typed + ending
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
  const enter = service => { setLast({ ...last, [at]: open }); setName(null); onOpen(all.includes(last[service]) ? last[service] : all.find(f => folderOf(f) === service)) }
  return (
    <div className="files">
      {services && (
        <div className="files-services" role="group" aria-label="Your services">
          {services.filter(s => all.some(f => folderOf(f) === s)).map(s => <button key={s} aria-pressed={s === at} data-marked={(marked && folderOf(marked) === s) || undefined} onClick={() => enter(s)}>{s}</button>)}
        </div>
      )}
      <div className="files-row">
        <div className="files-list" ref={list} role="group" aria-label={services ? `Files of ${at}` : 'Your files'}>
          {files.map(f => (
            <span key={f} className="files-tab" data-on={f === open || undefined} data-marked={f === marked || undefined}>
              <button aria-pressed={f === open} onClick={() => onOpen(f)}>{short(f)}</button>
              {f === open && !fixed.includes(f) && <button className="files-drop" aria-label={`Delete ${short(f)}`} onClick={() => onRemove(f)}><Cross size={15} /></button>}
            </span>
          ))}
          {name === null && <button className="files-new" onClick={() => setName('')}>New file</button>}
        </div>
        {children}
      </div>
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
