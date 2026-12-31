import { useEffect, useMemo, useState } from 'react'
import CodeMirror, { Decoration, EditorSelection, EditorView, GutterMarker, gutterLineClass, keymap, Prec, RangeSet, StateEffect, StateField, WidgetType } from '@uiw/react-codemirror'
import { java, javaLanguage } from '@codemirror/lang-java'
import { javascript, javascriptLanguage } from '@codemirror/lang-javascript'
import { PostgreSQL, SQLDialect, sql } from '@codemirror/lang-sql'
import { acceptCompletion, autocompletion, completeFromList } from '@codemirror/autocomplete'
import { HighlightStyle, indentUnit, StreamLanguage, syntaxHighlighting } from '@codemirror/language'
import { highlightCode, tagHighlighter, tags as t } from '@lezer/highlight'
import { reindent, writes } from '../content/indent.js'
import { useStep } from '../game/store.js'
import { lineNow } from './fault.js'

// Postgres has hundreds of keywords, including "name" and "id". Suggesting and
// colouring them all would confuse beginners, so only the taught ones count.
const railwaySql = SQLDialect.define({
  ...PostgreSQL.spec,
  keywords: `add all alter always and as asc avg begin between by case cascade check column commit conflict constraint count create
    cross default delete desc distinct do drop else end excluded exists explain foreign from full generated group having
    identity ilike in index inner insert into is join key left like limit max min not nothing null offset on or order
    outer over partition primary rank references returning right rollback row_number select set sum table then union
    unique update using values view when where with`.replace(/\s+/g, ' '),
})

/** A Dockerfile: a word at the start of each line, and AS and options after it. */
const docker = StreamLanguage.define({
  name: 'docker',
  startState: () => ({ goesOn: false }),
  token(stream, state) {
    if (stream.sol()) { stream.eatSpace(); if (stream.eol()) return null; if (stream.peek() === '#') { stream.skipToEnd(); return 'comment' } if (!state.goesOn && stream.match(/^[A-Za-z]+/)) return 'keyword' }
    state.goesOn = /\\\s*$/.test(stream.string)
    if (stream.eatSpace()) return null
    if (stream.match(/^"(?:[^"\\]|\\.)*"?/) || stream.match(/^'[^']*'?/)) return 'string'
    if (stream.match(/^AS\b/i)) return 'keyword'
    if (stream.match(/^--?[\w:.+-]+/)) return 'propertyName'
    if (!stream.match(/^[^\s"']+/)) stream.next()
    return null
  },
})
/** application.properties: names, and what they’re set to. */
const settings = StreamLanguage.define({
  name: 'settings',
  startState: () => ({ value: false }),
  token(stream, state) {
    if (stream.sol()) { state.value = false; stream.eatSpace(); if (/[#!]/.test(stream.peek() ?? '')) { stream.skipToEnd(); return 'comment' } }
    if (!state.value) { if (stream.match(/^[^=:]+/)) return 'propertyName'; stream.next(); state.value = true; return null }
    if (stream.match(/^\$\{[^}]*\}?/)) return 'meta'
    if (stream.match(/^\s*(?:\d[\d.]*(?:ms|s|m|h|d)?|true|false)\s*$/)) return 'number'
    stream.next()
    stream.match(/^[^$]*/)
    return 'string'
  },
})

const STYLES = [
  [[t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.moduleKeyword], 'keyword'],
  [[t.string, t.special(t.string)], 'string'],
  [[t.number, t.bool, t.null], 'number'],
  [[t.comment, t.lineComment, t.blockComment], 'comment'],
  [[t.function(t.variableName), t.function(t.propertyName), t.standard(t.name), t.typeName], 'call'],
  [[t.annotation, t.meta], 'note'],
  [[t.propertyName, t.definition(t.propertyName)], 'field'],
]
const editorColours = HighlightStyle.define(STYLES.flatMap(([tag, name]) => ({ tag, color: `var(--code-${name})`, ...(name === 'keyword' && { fontWeight: '650' }), ...(name === 'comment' && { fontStyle: 'normal' }) })))
const staticColours = tagHighlighter(STYLES.flatMap(([tags, name]) => tags.map(tag => ({ tag, class: `code-${name}` }))))

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '15px', backgroundColor: 'transparent', color: 'var(--ink)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.65', padding: '10px 0' },
  '.cm-gutters': { backgroundColor: 'transparent', border: 'none', color: 'var(--muted)' },
  '.cm-placeholder': { color: 'var(--muted)' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--code-active)' },
  '.cm-cursor': { borderLeftColor: 'var(--ink)', borderLeftWidth: '2px' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'var(--code-select) !important' },
  '.cm-tooltip': { backgroundColor: 'var(--panel)', color: 'var(--ink)', border: '1px solid var(--rule)', borderRadius: '6px', overflow: 'hidden' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--sign)', color: '#fff' },
  '.cm-fault': { backgroundColor: 'var(--bad-wash)', boxShadow: 'inset 3px 0 0 var(--bad)' },
  '.cm-gutterElement.cm-fault-number': { color: 'var(--bad)', fontWeight: '700' },
  '.cm-fault-note': { padding: '3px 14px 6px 12px', backgroundColor: 'var(--bad-wash)', boxShadow: 'inset 3px 0 0 var(--bad)', color: 'var(--bad)', fontFamily: 'var(--sans)', fontSize: '0.9em', fontWeight: '650', lineHeight: '1.4', whiteSpace: 'normal', overflowWrap: 'anywhere' },
  '.cm-matchingBracket': { backgroundColor: 'var(--code-select) !important', color: 'inherit !important' },
})

function railwayEditor(schema) {
  const columns = [...new Set(Object.values(schema ?? {}).flat())].map(label => ({ label, detail: 'column' }))
  return [
    sql({ dialect: railwaySql, schema, upperCaseKeywords: true }),
    railwaySql.language.data.of({ autocomplete: completeFromList(columns) }),
  ]
}

const stepIn = state => state.facet(indentUnit).length
const depth = line => /^ */.exec(line.text)[0].length
/** Tab goes on to the next step, or moves the marked lines there. So the code stays in line, wherever you press it. */
export function tab(view) {
  const { state } = view
  const step = stepIn(state)
  if (state.selection.ranges.every(r => r.empty)) {
    const change = state.changeByRange(({ from }) => {
      const insert = ' '.repeat(step - ((from - state.doc.lineAt(from).from) % step))
      return { changes: { from, insert }, range: EditorSelection.cursor(from + insert.length) }
    })
    view.dispatch(state.update(change, { userEvent: 'input', scrollIntoView: true }))
    return true
  }
  return moveLines(view, line => ({ from: line.from, insert: line.length ? ' '.repeat(step - (depth(line) % step)) : '' }))
}
/** Shift and Tab goes back to the step before. */
export const untab = view => moveLines(view, line => ({ from: line.from, to: line.from + (depth(line) && (depth(line) % stepIn(view.state) || stepIn(view.state))) }))
function moveLines(view, change) {
  const { doc, selection } = view.state
  const numbers = new Set(selection.ranges.flatMap(r => {
    const first = doc.lineAt(r.from).number
    const end = doc.lineAt(r.to)
    const last = !r.empty && end.from === r.to ? end.number - 1 : end.number // Marked up to the start of a line: that one stays.
    return Array.from({ length: last - first + 1 }, (_, i) => first + i)
  }))
  view.dispatch({ changes: [...numbers].map(n => change(doc.line(n))), userEvent: 'indent' })
  return true
}
// Escape and then Tab still leaves the editor, for people who don’t use a mouse. CodeMirror sees to that.
const tabKeys = Prec.highest(keymap.of([{ key: 'Tab', run: view => acceptCompletion(view) || tab(view), shift: untab }]))

// ---- The line that an error leads to ----
const setFault = StateEffect.define() // { line, note }, or null
/** What the error says, right below the line. */
class Note extends WidgetType {
  constructor(text) { super(); this.text = text }
  eq(other) { return other.text === this.text }
  toDOM() { const p = document.createElement('div'); p.className = 'cm-fault-note'; p.textContent = this.text; return p }
}
const NUMBER = new (class extends GutterMarker { elementClass = 'cm-fault-number' })()
const LINE = Decoration.line({ class: 'cm-fault' })
const DARK = { line: null, marks: Decoration.none }
function litUp(doc, line, note) {
  const { from, to, text } = doc.line(line)
  return { line, note, text: text.trim(), marks: Decoration.set([LINE.range(from), ...(note ? [Decoration.widget({ widget: new Note(note), block: true, side: 1 }).range(to)] : [])]) }
}
/** It stays with its line while others come and go, and goes out as soon as the line itself is changed. */
const lights = StateField.define({
  create: () => DARK,
  update(lit, tr) {
    const now = tr.effects.find(e => e.is(setFault))
    if (now) return now.value ? litUp(tr.state.doc, now.value.line, now.value.note) : DARK
    if (!tr.docChanged || !lit.line) return lit
    const old = tr.startState.doc.line(lit.line)
    const line = tr.state.doc.lineAt(tr.changes.mapPos(old.from + old.text.search(/\S|$/), 1))
    return line.text.trim() === lit.text ? litUp(tr.state.doc, line.number, lit.note) : DARK
  },
  provide: f => [
    EditorView.decorations.from(f, lit => lit.marks),
    gutterLineClass.compute([f], state => { const { line } = state.field(f); return line ? RangeSet.of([NUMBER.range(state.doc.line(line).from)]) : RangeSet.empty }),
  ],
})
const OPENS = 260 // ms, how long the results take to open (see .bench[data-split] in play.css)
/** Brings a line into view, by moving only the code and never the page around it. */
function reveal(view, line) {
  const { scrollDOM: box, state } = view
  const { top, bottom } = view.lineBlockAt(state.doc.line(line).from) // With the note below it
  if (top < box.scrollTop || bottom + 14 > box.scrollTop + box.clientHeight) box.scrollTop = top - box.clientHeight / 3
}

/** It holds back a new `value` for as long as somebody types. If the text comes from anywhere else, give it a new `key`. */
/** `fault` is a line to light up: { line, text, note } (see fault.js). If it was `asked` for, the cursor goes there too. */
export function Editor({ kind, schema, value, onChange, onRun, label, placeholder, fault = null }) {
  const step = useStep()
  const [view, setView] = useState(null)
  const extensions = useMemo(() => [
    kind === 'sql' ? railwayEditor(schema) : { spring: java, docker: () => docker, settings: () => settings }[kind]?.() ?? javascript(),
    // Nothing is preselected, so Enter always means "new line" unless you pick a suggestion.
    autocompletion({ selectOnOpen: false, icons: false }),
    syntaxHighlighting(editorColours),
    tabKeys,
    indentUnit.of(' '.repeat(step)),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ 'aria-label': label, tabindex: '0' }),
    lights,
    theme,
  ], [kind, schema, label, step])
  useEffect(() => {
    if (!view) return
    const { doc } = view.state
    const line = lineNow(fault, doc.toString())
    view.dispatch({ effects: setFault.of(line && { line, note: fault.note }) })
    if (!line && !fault?.asked) return
    const to = Math.min(line ?? fault.line, doc.lines)
    if (fault.asked) { view.dispatch({ selection: { anchor: doc.line(to).from } }); view.focus() }
    reveal(view, to)
    // Lines that were far away are measured only now.
    const again = () => reveal(view, Math.min(to, view.state.doc.lines))
    const frame = requestAnimationFrame(again)
    const later = setTimeout(again, OPENS) // The results may be on their way up over it.
    return () => { cancelAnimationFrame(frame); clearTimeout(later) }
  }, [view, fault])

  return (
    <div className="editor" onKeyDownCapture={e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); onRun() }
    }}>
      <CodeMirror value={value} placeholder={placeholder} onChange={onChange} onCreateEditor={setView} extensions={extensions} theme="none" height="100%" indentWithTab={false} basicSetup={{ autocompletion: false, foldGutter: false, highlightSelectionMatches: false, syntaxHighlighting: false }} />
    </div>
  )
}

const ENDINGS = { sql: 'sql', java: 'spring', js: 'node', json: 'node' }
/** The language of a file. A Node.js project has SQL in it too. */
export const languageOf = (file, kind) => ENDINGS[file?.split('.').at(-1)] ?? writes({ file, kind })

const PARSERS = { sql: railwaySql.language.parser, spring: javaLanguage.parser, docker: docker.parser, settings: settings.parser }

/** Code as a list of [text, class], so that it can be shown in its colours. */
export function colour(kind, code) {
  const out = []
  highlightCode(code, (PARSERS[kind] ?? javascriptLanguage.parser).parse(code), staticColours, (text, cls) => out.push([text, cls]), () => out.push(['\n', '']))
  return out
}

// In these, white space means something, so they stay as they are.
const AS_IT_IS = /\.(ya?ml|properties|md|sh)$|Dockerfile$/

/**
 * Coloured code that can't be edited, without the weight of an editor. It's as tall as the code, and a long line
 * goes on below, a little further in. `lit` lists line numbers to light up. `fault` is a line
 * that an error leads to: { line, note }. `file` is its name, if it has one.
 */
export function CodeBlock({ kind, lit, fault, file, children }) {
  const step = useStep()
  const lines = useMemo(() => {
    const out = [[]]
    for (const [text, cls] of colour(kind, AS_IT_IS.test(file) ? children : reindent(children, step, kind))) text === '\n' ? out.push([]) : out.at(-1).push([text, cls])
    return out
  }, [kind, file, children, step])
  return (
    <pre className={`code-block${lit?.length ? ' has-lit' : ''}`}><code>
      {lines.map((parts, i) => <span key={i} className={`code-line${lit?.includes(i + 1) ? ' is-lit' : ''}${fault?.line === i + 1 ? ' is-fault' : ''}`} style={{ '--in': /^ */.exec(parts.map(p => p[0]).join(''))[0].length }}>{parts.map(([text, cls], j) => <span key={j} className={cls}>{text}</span>)}{fault?.line === i + 1 ? <span className="code-fault">{fault.note}</span> : '\n'}</span>)}
    </code></pre>
  )
}
