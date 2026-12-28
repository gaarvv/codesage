// The lesson page: code with gaps, and the Tab key.
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { stepOf, tab, untab } from '../src/components/Code.jsx'
import { dropInRow, dropTile, fillGaps, gapsFor, pretty, tokens } from '../src/content/gaps.js'
import { load, portable } from '../src/game/store.js'

const show = ({ parts, tiles }) => parts.map(p => (p.gap === undefined ? p.text : `⟦${tiles[p.gap]}⟧`)).join('')
const all = gaps => gaps.tiles.map((_, i) => i)

describe('tiles', () => {
  const query = { kind: 'sql', starter: 'SELECT name\nFROM passengers\nWHERE \n', solution: "SELECT name FROM passengers WHERE tier = 'standard' AND email IS NULL" }
  const method = {
    kind: 'spring',
    starter: 'class Fares {\n\n  static int fare(int zones, int age) {\n    int full = zones * 4;\n    return 0;\n  }\n}\n',
    solution: 'class Fares {\n\n  static int fare(int zones, int age) {\n    int full = zones * 4;\n    if (age < 6) {\n      return 0;\n    }\n    if (age < 16) {\n      return full / 2;\n    }\n    return full;\n  }\n}\n',
  }

  it('leave what was given where it is', () => {
    expect(show(gapsFor(query))).toBe("SELECT name\nFROM passengers\nWHERE ⟦tier⟧ ⟦=⟧ ⟦'standard'⟧ ⟦AND⟧ ⟦email⟧ ⟦IS NULL⟧")
  })
  it('are whole lines in a longer file', () => {
    const gaps = gapsFor(method)
    expect(gaps.whole).toBe(true)
    expect(show(gaps)).toContain('    ⟦if (age < 6) {⟧\n      return 0;\n    }\n    ⟦if (age < 16) {⟧\n      ⟦return full / 2;⟧\n    }\n    ⟦return full;⟧\n')
  })
  it('make the solution again', () => {
    for (const level of [query, method]) expect(fillGaps(gapsFor(level), all(gapsFor(level)))).toBe(pretty(level).trimEnd())
  })
  it('can stand in a wrong place without words growing together', () => {
    const gaps = gapsFor(query)
    const code = fillGaps(gaps, { 0: 3, 1: 0 })
    expect(code).toBe('SELECT name\nFROM passengers\nWHERE AND tier    ')
  })
  it('keep a text with spaces in one piece', () => {
    expect(tokens("name = 'Ben Whitlock' -- him\nAND x").map(t => t.text)).toEqual(['name', '=', "'Ben Whitlock'", '-- him', 'AND', 'x'])
  })
})

describe('the Tab key', () => {
  /** What the text looks like afterwards. « and » mark what's selected, and | is the cursor. */
  const press = (how, marked) => {
    const [from, to] = marked.includes('|') ? [marked.indexOf('|'), marked.indexOf('|')] : [marked.indexOf('«'), marked.indexOf('»') - 1]
    const view = { state: EditorState.create({ doc: marked.replace(/[«»|]/g, ''), selection: EditorSelection.single(from, to) }), dispatch(change) { this.state = (change.state ? change : this.state.update(change)).state } }
    expect(how(view)).toBe(true) // or the browser would move on to the next button
    return view.state.doc.toString()
  }
  it('puts in four spaces where the cursor is', () => {
    expect(press(tab, 'int a;\n|int b;')).toBe('int a;\n    int b;')
    expect(press(tab, 'int| a;')).toBe('int     a;')
  })
  it('moves marked lines, but no empty ones', () => {
    expect(press(tab, 'if (x) {\n«a();\n\nb();»\n}')).toBe('if (x) {\n    a();\n\n    b();\n}')
    expect(press(tab, '«a();\n»b();')).toBe('    a();\nb();')
  })
  it('goes back with Shift', () => {
    expect(press(untab, '«      a();\n  b();\nc();»')).toBe('  a();\nb();\nc();')
    expect(press(untab, '    a();|')).toBe('a();')
  })
})

describe('Enter after an open bracket', () => {
  const step = text => stepOf(EditorState.create({ doc: text }).doc).length
  it('goes in as far as Tab does, in a new file', () => {
    expect(step('')).toBe(4)
    expect(step('class Fares {\n\n}')).toBe(4)
  })
  it('keeps to the code that was given', () => {
    expect(step('class Fares {\n  int a;\n    int b;\n}')).toBe(2)
    expect(step('/**\n * Two stars are no step.\n */\nclass Fares {\n    int a;\n}')).toBe(4)
  })
})

describe('the choice between tiles and writing', () => {
  it('stays on this device', () => {
    expect(load('{}').typing).toBeNull()
    expect(load('{"typing":true}').typing).toBe(true)
    expect(portable({ xp: 5, typing: true })).toEqual({ xp: 5 })
  })
})

describe('dropping a tile', () => {
  const placed = { 0: 4, 2: 7 }
  it('puts it into a gap, and sends back what was there', () => {
    expect(dropTile(placed, 5, undefined, 1)).toEqual({ 0: 4, 1: 5, 2: 7 })
    expect(dropTile(placed, 5, undefined, 0)).toEqual({ 0: 5, 2: 7 })
  })
  it('moves one from gap to gap, or lets two change places', () => {
    expect(dropTile(placed, 4, 0, 1)).toEqual({ 1: 4, 2: 7 })
    expect(dropTile(placed, 4, 0, 2)).toEqual({ 0: 7, 2: 4 })
    expect(dropTile(placed, 4, 0, 0)).toEqual(placed)
  })
  it('takes it out when it lands outside', () => {
    expect(dropTile(placed, 4, 0, null)).toEqual({ 2: 7 })
    expect(placed).toEqual({ 0: 4, 2: 7 })
  })
  it('keeps the order of a row', () => {
    expect(dropInRow([], 3, 0)).toEqual([3])
    expect(dropInRow([1, 2], 3, 1)).toEqual([1, 3, 2])
    expect(dropInRow([1, 2, 3], 1, 3)).toEqual([2, 3, 1])
    expect(dropInRow([1, 2, 3], 3, 0)).toEqual([3, 1, 2])
    expect(dropInRow([1, 2, 3], 2, 2)).toEqual([1, 2, 3])
    expect(dropInRow([1, 2, 3], 2, null)).toEqual([1, 3])
  })
})
