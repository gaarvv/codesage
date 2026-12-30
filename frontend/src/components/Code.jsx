import { useMemo } from 'react'
import CodeMirror, { EditorSelection, EditorView, keymap, Prec } from '@uiw/react-codemirror'
import { java, javaLanguage } from '@codemirror/lang-java'
import { javascript, javascriptLanguage } from '@codemirror/lang-javascript'
import { PostgreSQL, SQLDialect, sql } from '@codemirror/lang-sql'
import { acceptCompletion, autocompletion, completeFromList } from '@codemirror/autocomplete'
import { HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language'
import { highlightCode, tagHighlighter, tags as t } from '@lezer/highlight'
import { reindent } from '../content/indent.js'
import { useStep } from '../game/store.js'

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

/** It holds back a new `value` for as long as somebody types. If the text comes from anywhere else, give it a new `key`. */
export function Editor({ kind, schema, value, onChange, onRun, label, placeholder }) {
  const step = useStep()
  const extensions = useMemo(() => [
    kind === 'sql' ? railwayEditor(schema) : kind === 'spring' ? java() : javascript(),
    // Nothing is preselected, so Enter always means "new line" unless you pick a suggestion.
    autocompletion({ selectOnOpen: false, icons: false }),
    syntaxHighlighting(editorColours),
    tabKeys,
    indentUnit.of(' '.repeat(step)),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ 'aria-label': label, tabindex: '0' }),
    theme,
  ], [kind, schema, label, step])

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

// In these, white space means something, so they stay as they are.
const AS_IT_IS = /\.(ya?ml|properties|md|sh)$|Dockerfile$/

/**
 * Coloured code that can't be edited, without the weight of an editor. It's as tall as the code, and a long line
 * goes on below, a little further in. `lit` lists line numbers to light up. `file` is its name, if it has one.
 */
export function CodeBlock({ kind, lit, file, children }) {
  const step = useStep()
  const lines = useMemo(() => {
    const out = [[]]
    for (const [text, cls] of colour(kind, AS_IT_IS.test(file) ? children : reindent(children, step, kind))) text === '\n' ? out.push([]) : out.at(-1).push([text, cls])
    return out
  }, [kind, file, children, step])
  return (
    <pre className={`code-block${lit?.length ? ' has-lit' : ''}`}><code>
      {lines.map((parts, i) => <span key={i} className={`code-line${lit?.includes(i + 1) ? ' is-lit' : ''}`} style={{ '--in': /^ */.exec(parts.map(p => p[0]).join(''))[0].length }}>{parts.map(([text, cls], j) => <span key={j} className={cls}>{text}</span>)}{'\n'}</span>)}
    </code></pre>
  )
}
