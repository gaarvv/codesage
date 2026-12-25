import { useMemo } from 'react'
import CodeMirror, { EditorView } from '@uiw/react-codemirror'
import { javascript, javascriptLanguage } from '@codemirror/lang-javascript'
import { PostgreSQL, SQLDialect, sql } from '@codemirror/lang-sql'
import { autocompletion, completeFromList } from '@codemirror/autocomplete'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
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

export function Editor({ kind, schema, value, onChange, onRun, label }) {
  const extensions = useMemo(() => [
    kind === 'sql' ? railwayEditor(schema) : javascript(),
    // Nothing is preselected, so Enter always means "new line" unless you pick a suggestion.
    autocompletion({ selectOnOpen: false, icons: false }),
    syntaxHighlighting(editorColours),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ 'aria-label': label }),
    theme,
  ], [kind, schema, label])

  return (
    <div className="editor" onKeyDownCapture={e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); onRun() }
    }}>
      <CodeMirror value={value} onChange={onChange} extensions={extensions} theme="none" height="100%" indentWithTab={false} basicSetup={{ autocompletion: false, foldGutter: false, highlightSelectionMatches: false, syntaxHighlighting: false }} />
    </div>
  )
}

const sqlParser = railwaySql.language.parser

/** Coloured code that can't be edited, without the weight of an editor. */
export function CodeBlock({ kind, children }) {
  const lines = useMemo(() => {
    const out = [[]]
    const tree = (kind === 'sql' ? sqlParser : javascriptLanguage.parser).parse(children)
    highlightCode(children, tree, staticColours, (text, cls) => out.at(-1).push([text, cls]), () => out.push([]))
    return out
  }, [kind, children])
  return (
    <pre className="code-block" tabIndex={0}><code>
      {lines.map((parts, i) => <span key={i} className="code-line">{parts.map(([text, cls], j) => <span key={j} className={cls}>{text}</span>)}{'\n'}</span>)}
    </code></pre>
  )
}
