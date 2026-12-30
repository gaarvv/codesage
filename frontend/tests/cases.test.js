import { describe, expect, it } from 'vitest'
import { atFirst, openAtFirst, rowsOf } from '../src/content/cases.js'
import { compact, sentWith } from '../src/components/compact.js'

describe('rows of a test case', () => {
  it('puts calls without an answer into the row of the next one that has one', () => {
    const steps = [{ in: 'a = new A()' }, { in: 'a.add(1)' }, { in: 'a.sum()', out: '1' }, { in: 'a.clear()' }]
    expect(rowsOf({ steps })).toEqual([{ ins: steps.slice(0, 3), out: steps[2] }, { ins: [steps[3]], out: {} }])
  })
  it('ends with whatever else is compared', () => {
    expect(rowsOf({ steps: [{ in: 'f()', out: '1' }], also: [['the number of tries', '3']] })[1]).toEqual({ what: 'the number of tries', out: { out: '3' } })
  })
  it('shows the beginning and the end of a long one', () => {
    const rows = n => Array.from({ length: n }, (_, i) => i)
    expect(atFirst(rows(6))).toEqual([rows(6), []])
    expect(atFirst(rows(9))).toEqual([[0, 1], [7, 8]])
  })
  it('opens the first ones, and at least one', () => {
    const long = { steps: Array.from({ length: 5 }, () => ({ in: 'f()', out: '1' })) }
    expect(openAtFirst([long, long])).toBe(2)
    expect(openAtFirst([long, long, long, long])).toBe(2)
    expect(openAtFirst([long], 3)).toBe(1)
  })
})

describe('values in short', () => {
  it('keeps small ones in a line', () => {
    expect(compact({ id: 1, tags: [], more: {} })).toBe('{ id: 1, tags: [], more: {} }')
  })
  it('says who is logged in', () => {
    expect(sentWith({ authorization: `Basic ${btoa('ada:blue-train')}` })).toEqual(['logged in as ada, with the password blue-train'])
    expect(sentWith({ 'X-Request-Id': 'phone-17' })).toEqual(['X-Request-Id: phone-17'])
  })
})
