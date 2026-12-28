import { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { lineOf } from '../content/lines.js'
import { Bullet } from './Bits.jsx'
import { Bars, Book, Bulb, Chat, Check, Cross, Files, Key, Table } from './Icons.jsx'
import Grip from './Grip.jsx'
import { Strip } from './Lesson.jsx'
import Owl from './Owl.jsx'
import { JobDot, PAGES, Profile } from './You.jsx'

const ICONS = { learn: Book, job: Check, data: Table, files: Files, help: Bulb, interview: Chat, answer: Key }

/** The menu, which slides in from the left: first the parts of this page, then the rest of the site. */
function Menu({ title, parts, part, onPart, onClose }) {
  const dialog = useRef(null)
  const close = () => dialog.current.close()
  useEffect(() => { if (!dialog.current.open) dialog.current.showModal() }, [])
  return (
    <dialog ref={dialog} className="menu" onClose={onClose} onClick={e => { if (e.target === dialog.current) close() }} aria-label="Menu">
      <div className="menu-top">
        <Link to="/" className="logo" aria-label="CodeSage home"><img src="/favicon.svg" width="32" height="32" alt="" /><span>CodeSage</span></Link>
        <button className="icon-btn" onClick={close} aria-label="Close the menu"><Cross /></button>
      </div>
      <nav aria-label="This page">
        <h2>{title}</h2>
        {parts.map(([id, name]) => {
          const Icon = ICONS[id]
          return <button key={id} aria-current={id === part ? 'true' : undefined} onClick={() => { onPart(id); close() }}><Icon size={22} />{name}</button>
        })}
      </nav>
      <nav className="menu-site" aria-label="Main">
        <h2>Go to</h2>
        {PAGES.map(([to, name, Icon]) => <NavLink key={to} to={to}><Icon size={20} />{name}{to === '/map' && <JobDot />}</NavLink>)}
      </nav>
    </dialog>
  )
}

/**
 * The one bar of a lesson or a build. On the left the menu, the name and how far you are in the
 * module. On the right, above the code, whatever is inside: Run and its neighbours, and last of all you.
 * `parts` are [id, name] of what the left half of the page can show. `onRun` is for the keys.
 */
export default function WorkBar({ item, title, arrived, parts, part, onPart, onRun, children }) {
  const [menu, setMenu] = useState(false)
  useRunKeys(onRun)
  return (
    <div className="workbar">
      <div className="workbar-where">
        <button className="workbar-menu" onClick={() => setMenu(true)} aria-haspopup="dialog" aria-label="Menu"><Bars size={24} /></button>
        <Link to={`/map/${item.line}`} className="play-line" aria-label={`${lineOf(item.line).name} line map`}><Bullet line={item.line} /></Link>
        <h1>{title}</h1>
        <Strip item={item} arrived={arrived} />
      </div>
      <div className="workbar-tools" role="group" aria-label="Tools">{children}</div>
      <Profile />
      {menu && <Menu title={title} parts={parts} part={part} onPart={onPart} onClose={() => setMenu(false)} />}
    </div>
  )
}

/** Ctrl or ⌘ + Enter runs from anywhere on the page. In the editor, the editor does it. */
function useRunKeys(onRun) {
  const latest = useRef(onRun)
  useEffect(() => { latest.current = onRun })
  useEffect(() => {
    const press = e => {
      if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.defaultPrevented || document.querySelector('dialog[open]')) return
      e.preventDefault() // or the button that has the focus is pressed as well
      latest.current?.()
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [])
}

/** Above what the left half shows instead of the lesson, with the way back. */
export function PartHead({ name, back, onBack }) {
  const head = useRef(null)
  useEffect(() => { head.current.focus({ preventScroll: true }); head.current.scrollIntoView({ block: 'nearest' }) }, [name])
  return <div className="part-head"><h2 ref={head} tabIndex={-1}>{name}</h2><button onClick={onBack}>{back}</button></div>
}

/** Tiles to drag, or an editor to type in. The choice stays for all lessons on this device. */
export function Modes({ typing, onChange }) {
  return (
    <div className="langs" role="group" aria-label="How you answer">
      <button type="button" aria-pressed={!typing} onClick={() => onChange(false)}>Tiles</button>
      <button type="button" aria-pressed={typing} onClick={() => onChange(true)}>Write<span> code</span></button>
    </div>
  )
}

/** What a run brought, below the code: as tall as it needs to be, or as you drag it, and it can be put away. */
export function Result({ says, picture, busy, tools, onClose, children }) {
  const close = () => { onClose(); document.querySelector('.tool-run')?.focus({ preventScroll: true }) }
  return (
    <>
      <Grip name="result" label="the result" />
      <div className="bench-out" data-busy={busy || undefined}>
        {picture}
        <div className="result-line"><Owl size={44} mood={says.mood} /><p role="status">{says.text}</p>{tools}<button className="icon-btn" onClick={close} aria-label="Close the result"><Cross /></button></div>
        {children}
      </div>
    </>
  )
}

/** Whether something takes so long that it needs a word. */
export function useSlow(busy) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!busy) return
    const t = setTimeout(() => setSlow(true), 500)
    return () => { clearTimeout(t); setSlow(false) }
  }, [busy])
  return slow
}
