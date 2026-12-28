import { useEffect, useMemo, useRef } from 'react'
import CodeMirror, { EditorView, keymap, Prec } from '@uiw/react-codemirror'
import { java, javaLanguage } from '@codemirror/lang-java'
import { javascript, javascriptLanguage } from '@codemirror/lang-javascript'
import { PostgreSQL, SQLDialect, sql } from '@codemirror/lang-sql'
import { acceptCompletion, autocompletion, completeFromList } from '@codemirror/autocomplete'
import { HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language'
import { highlightCode, tagHighlighter, tags as t } from '@lezer/highlight'

// Postgres has hundreds of keywords, including "name" and "id". Suggesting and
// colouring them all would confuse beginners, so only the taught ones count.
const railwaySql = SQLDialect.define({
  ...PostgreSQL.spec,
  keywords: `add all alter always and as asc avg begin between by case cascade check commit conflict constraint count create
    cross default delete desc distinct do drop else end excluded exists explain foreign from full generated group having
    identity ilike in index inner insert into is join key left like limit max min not nothing null offset on or order
    outer over partition primary rank references returning right rollback row_number select set sum table then union
    unique update using values view when where with`,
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
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--code-active)' },
  '.cm-cursor': { borderLeftColor: 'var(--ink)', borderLeftWidth: '2px' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'var(--code-select) !important' },
  '.cm-tooltip': { backgroundColor: 'var(--panel)', color: 'var(--ink)', border: '1px solid var(--rule)', borderRadius: '6px', overflow: 'hidden' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--sign)', color: '#fff' },
  '.cm-matchingBracket': { backgroundColor: 'var(--code-select) !important', color: 'inherit !important' },
})

function railwayEditor(schema) {
  const columns = [...new Set(Object.values(schema ?? {}).flat())].map(label => ({ label, detail: 'column' }))
  return [
    sql({ dialect: railwaySql, schema, upperCaseKeywords: true }),
    railwaySql.language.data.of({ autocomplete: completeFromList(columns) }),
  ]
}

const TAB = '    '
/** Tab puts in four spaces, or moves the marked lines four spaces to the right. */
export function tab(view) {
  const { state } = view
  if (state.selection.ranges.every(r => r.empty)) { view.dispatch(state.update(state.replaceSelection(TAB), { userEvent: 'input', scrollIntoView: true })); return true }
  return moveLines(view, line => ({ from: line.from, insert: line.length ? TAB : '' }))
}
/** Shift and Tab takes them away again. */
export const untab = view => moveLines(view, line => ({ from: line.from, to: line.from + /^ {0,4}/.exec(line.text)[0].length }))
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
/** How far Enter goes in after an open bracket: as far as the code that's there, or four spaces like Tab. */
export function stepOf(doc) {
  let step = 4
  for (const line of doc.iterLines()) { const n = /^ *(?=[^\s*])/.exec(line)?.[0].length; if (n >= 2) step = Math.min(step, n) }
  return ' '.repeat(step)
}
// Escape and then Tab still leaves the editor, for people who don’t use a mouse. CodeMirror sees to that.
const tabKeys = Prec.highest(keymap.of([{ key: 'Tab', run: view => acceptCompletion(view) || tab(view), shift: untab }]))

export function Editor({ kind, schema, value, onChange, onRun, label, placeholder }) {
  const extensions = useMemo(() => [
    kind === 'sql' ? railwayEditor(schema) : kind === 'spring' ? java() : javascript(),
    // Nothing is preselected, so Enter always means "new line" unless you pick a suggestion.
    autocompletion({ selectOnOpen: false, icons: false }),
    syntaxHighlighting(editorColours),
    tabKeys,
    indentUnit.compute(['doc'], state => stepOf(state.doc)),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ 'aria-label': label, tabindex: '0' }),
    theme,
  ], [kind, schema, label])

  return (
    <div className="editor" onKeyDownCapture={e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); onRun() }
    }}>
      <CodeMirror value={value} placeholder={placeholder} onChange={onChange} extensions={extensions} theme="none" height="100%" indentWithTab={false} basicSetup={{ autocompletion: false, foldGutter: false, highlightSelectionMatches: false, syntaxHighlighting: false }} />
    </div>
  )
}

const ENDINGS = { sql: 'sql', java: 'spring', js: 'node', json: 'node' }
/** The language of a file. A Node.js project has SQL in it too. */
export const languageOf = (file, kind) => ENDINGS[file?.split('.').at(-1)] ?? kind

const PARSERS = { sql: railwaySql.language.parser, spring: javaLanguage.parser }

/** Code as a list of [text, class], so that it can be shown in its colours. */
export function colour(kind, code) {
  const out = []
  highlightCode(code, (PARSERS[kind] ?? javascriptLanguage.parser).parse(code), staticColours, (text, cls) => out.push([text, cls]), () => out.push(['\n', '']))
  return out
}

/** Coloured code that can't be edited, without the weight of an editor. `lit` lists line numbers to light up. */
export function CodeBlock({ kind, lit, children }) {
  const lines = useMemo(() => {
    const out = [[]]
    for (const [text, cls] of colour(kind, children)) text === '\n' ? out.push([]) : out.at(-1).push([text, cls])
    return out
  }, [kind, children])
  // Long examples scroll to the lines being explained, without moving the page.
  const box = useRef(null)
  const first = lit?.[0]
  useEffect(() => {
    if (!first || !box.current) return
    const line = box.current.querySelectorAll('.code-line')[first - 1]
    const end = box.current.querySelectorAll('.code-line')[lit.at(-1) - 1]
    const { clientHeight: h, scrollTop: top } = box.current
    if (line.offsetTop < top || end.offsetTop + end.offsetHeight > top + h) box.current.scrollTo({ top: line.offsetTop - 24, behavior: 'smooth' })
  }, [first, lit])
  return (
    <pre ref={box} className={`code-block${lit?.length ? ' has-lit' : ''}`} tabIndex={0}><code>
      {lines.map((parts, i) => <span key={i} className={`code-line${lit?.includes(i + 1) ? ' is-lit' : ''}`}>{parts.map(([text, cls], j) => <span key={j} className={cls}>{text}</span>)}{'\n'}</span>)}
    </code></pre>
  )
}
