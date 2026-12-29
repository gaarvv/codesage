// Finding the difference between two outputs.
import { describe, expect, it } from 'vitest'
import { marks, offRows } from '../src/components/marks.js'
import { reach } from '../src/components/Visual.jsx'
import { forget, lay, mustEqual, withSides } from '../src/engine/compare.js'

const shown = pieces => pieces.map(([text, off]) => (off ? `«${text}»` : text)).join('')
const both = (got, expected) => marks(got, expected).map(shown)

describe('marks', () => {
  it('nothing where nothing differs', () => {
    expect(both('12', '12')).toEqual(['12', '12'])
  })
  it('a whole word or number, and only that', () => {
    expect(both('{ name: "Ann", age: 12 }', '{ name: "Ann", age: 13 }')).toEqual(['{ name: "Ann", age: «12» }', '{ name: "Ann", age: «13» }'])
    expect(both('"1 ticket"', '"1 tickets"')).toEqual(['"1 «ticket»"', '"1 «tickets»"'])
    expect(both('nothing', '3')).toEqual(['«nothing»', '«3»'])
  })
  it('each word that differs, not everything between them', () => {
    expect(both('{ Ann: 0, Ben: 0 }', '{ Ann: 300, Ben: 299 }')).toEqual(['{ Ann: «0», Ben: «0» }', '{ Ann: «300», Ben: «299» }'])
    expect(both('"Paid 12"', '"Refund of 12 now"')).toEqual(['"«Paid» 12"', '"«Refund of »12« now»"'])
  })
  it('the part that’s missing on the other side', () => {
    expect(both('[1, 2]', '[1, 2, 3]')).toEqual(['[1, 2]', '[1, 2«, 3»]'])
  })
  it('lines that only one side has', () => {
    expect(both('[\n  1,\n  2\n]', '[\n  1,\n  3,\n  2\n]')).toEqual(['[\n  1,\n  2\n]', '[\n  1,\n«  3,»\n  2\n]'])
    expect(both('a\nb\nc', 'a\nx\nc\nd')).toEqual(['a\n«b»\nc', 'a\n«x»\nc\n«d»'])
  })
  it('one line of many', () => {
    expect(both('{\n  a: 1,\n  b: 2\n}', '{\n  a: 1,\n  b: 7\n}')).toEqual(['{\n  a: 1,\n  b: «2»\n}', '{\n  a: 1,\n  b: «7»\n}'])
  })
})

describe('rows of a table', () => {
  it('that the other one doesn’t have', () => {
    expect(offRows([[1, 'a'], [2, 'b']], [[1, 'a'], [2, 'c']])).toEqual([false, true])
    expect(offRows([[1], [1]], [[1]])).toEqual([false, true])
    expect(offRows([[1]], [[1], [2]])).toEqual([false])
  })
  it('that stand in the wrong place', () => {
    expect(offRows([[1], [3], [2]], [[1], [2], [3]])).toEqual([false, true, true])
  })
})

describe('the two sides of a check', () => {
  const show = v => (typeof v === 'string' ? v : JSON.stringify(v))
  const compare = (got, expected, what = 'the fare') => { forget(); try { mustEqual(got, expected, what, show); return withSides({ name: 'x', ok: true }) } catch (e) { return withSides({ name: 'x', ok: false, message: e.message }) } }

  it('come with every comparison, whether it’s right or not', () => {
    expect(compare(4, 5)).toMatchObject({ ok: false, sides: { what: 'the fare', got: '4', expected: '5' } })
    expect(compare(5, 5)).toMatchObject({ ok: true, sides: { got: '5', expected: '5' } })
    expect(compare(4, 5).sides.more).toBeUndefined()
  })
  it('keep what the message says besides', () => {
    forget()
    let message
    try { mustEqual(undefined, 5, 'the fare', show) } catch (e) { message = e.message }
    expect(withSides({ ok: false, message: 'Expected the fare to be 5, but nothing came back. The app said: no such table' }).sides.more).toBe('The app said: no such table')
    expect(withSides({ ok: false, message: `${message}. Check line 3.` }).sides.more).toBe('Check line 3.')
  })
  it('are left out if something else went wrong', () => {
    forget()
    mustEqual(5, 5, 'the fare', show)
    expect(withSides({ ok: false, message: 'The seat was sold twice.' })).toEqual({ ok: false, message: 'The seat was sold twice.' })
    forget()
    expect(withSides({ ok: true })).toEqual({ ok: true })
  })
  it('are written the way a person would', () => {
    expect(lay('Ann')).toBe('"Ann"')
    expect(lay(undefined)).toBe('nothing')
    expect(lay({ b: 1, a: [1, 'x'] }, { a: 0, b: 0 })).toBe('{ a: [1, "x"], b: 1 }')
    expect(lay({ 'two words': null })).toBe('{ "two words": null }')
    expect(lay([{ name: 'Ann Whitlock', seat: '12A' }, { name: 'Ben Whitlock', seat: '12B' }])).toBe('[\n  { name: "Ann Whitlock", seat: "12A" },\n  { name: "Ben Whitlock", seat: "12B" }\n]')
  })
  it('get a limit, as nobody reads a thousand lines', () => {
    expect(compare(Array.from({ length: 1000 }, (_, i) => `number ${i}`), []).sides.got.split('\n')).toHaveLength(41)
  })
})

describe('a step of the explainer', () => {
  // The pane goes from 0 to 500, and the words begin at 400.
  const at = change => reach({ top: 0, bottom: 500, edge: 400, first: 100, last: 120, end: 500, ...change })
  it('stays where everything can be seen', () => {
    expect(at({})).toBe(0)
  })
  it('goes back up to lines that are gone', () => {
    expect(at({ first: -80, last: -60, end: 900 })).toBe(-80)
    expect(at({ first: -80, last: -60, end: 450 })).toBe(-80)
  })
  it('goes down just far enough for lines below the words', () => {
    expect(at({ first: 460, last: 480, end: 1200 })).toBe(80)
    expect(at({ first: 300, last: 900, end: 1200 })).toBe(300) // the first line matters most
  })
  it('brings the picture in, if both fit', () => {
    expect(at({ end: 580 })).toBe(80)
    expect(at({ end: 700 })).toBe(0)
  })
})
