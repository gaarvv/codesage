import { describe, expect, it } from 'vitest'
import { columnsOf, labelOf, lastPart, rowsOf } from '../src/services/talk.js'
import { said, talk } from '../src/content/talk.js'
import { either } from '../src/content/language.js'

const ORDER = ['you -> door: POST /api/orders', 'door -> orders: POST /orders', 'orders -> menu: GET /dishes/7', 'orders <- menu: 200', 'orders => placed: 17', 'door <- orders: 201', 'you <- door: 201', 'kitchen <= placed: 17']

describe('What services said, written down', () => {
  it('becomes the same steps that the engines note down', () => {
    expect(said(ORDER)).toEqual([
      { kind: 'ask', id: 1, from: 'you', to: 'door', text: 'POST /api/orders' },
      { kind: 'ask', id: 2, from: 'door', to: 'orders', text: 'POST /orders' },
      { kind: 'ask', id: 3, from: 'orders', to: 'menu', text: 'GET /dishes/7' },
      { kind: 'reply', id: 3, from: 'menu', to: 'orders', text: '200', bad: false },
      { kind: 'event', from: 'orders', to: 'kafka', topic: 'placed', text: '17' },
      { kind: 'reply', id: 2, from: 'orders', to: 'door', text: '201', bad: false },
      { kind: 'reply', id: 1, from: 'door', to: 'you', text: '201', bad: false },
      { kind: 'hears', from: 'kafka', to: 'kitchen', topic: 'placed', text: '17', again: false },
    ])
  })
  it('knows trouble too', () => {
    expect(said(['menu off', 'orders x> menu: GET /dishes/7', 'menu on', 'menu dies'])).toEqual([
      { kind: 'stops', from: 'menu' }, { kind: 'ask', id: 1, from: 'orders', to: 'menu', text: 'GET /dishes/7' }, { kind: 'off', id: 1, from: 'menu', to: 'orders', ms: 0 },
      { kind: 'starts', from: 'menu' }, { kind: 'dies', from: 'menu' },
    ])
    expect(said(['orders -> bank: POST /payments', 'orders <x bank', 'orders -> bank: POST /payments', 'orders .. bank: 1500']).filter(s => s.kind !== 'ask')).toEqual([
      { kind: 'lost', id: 1, from: 'bank', to: 'orders', text: '' }, { kind: 'late', id: 2, from: 'bank', to: 'orders', text: '', ms: 1500 },
    ])
    expect(said(['you -> orders: GET /orders/9', 'you <- orders: 404'])[1].bad).toBe(true)
    expect(said(['kitchen <= placed: 17, once more'])[0]).toMatchObject({ text: '17', again: true })
    expect(said(['sales ~> page: 412 left'])).toEqual([{ kind: 'line', from: 'sales', to: 'page', text: '412 left' }])
    expect(said(['kitchen <= placed'])[0]).toMatchObject({ topic: 'placed', text: '', again: false })
  })
  it('refuses what can’t be: an answer without a question, or a typing mistake', () => {
    expect(() => said(['orders <- menu: 200'])).toThrow('orders never asked menu')
    expect(() => said(['orders asks menu'])).toThrow('isn’t something that services say')
  })
  it('gives a lesson its frames', () => {
    const picture = talk(['orders', 'menu'], [1, 'First.', 'orders -> menu: GET /dishes/7'], [either(2, 3), 'Then.', 'orders <- menu: 200', 'orders => placed'])
    expect(picture.kind).toBe('talk')
    expect(picture.talk).toHaveLength(3)
    expect(picture.frames).toEqual([{ on: [1], say: 'First.', shown: 1 }, { on: either([2], [3]), say: 'Then.', shown: 3 }])
  })
})

describe('The drawing of it', () => {
  it('has a column for each service, with whoever starts on the left and Kafka on the right', () => {
    expect(columnsOf(said(ORDER))).toEqual(['you', 'door', 'orders', 'menu', 'kitchen', 'kafka'])
    expect(columnsOf(said(ORDER), ['menu', 'orders', 'rewards'])).toEqual(['you', 'menu', 'orders', 'rewards', 'door', 'kitchen', 'kafka'])
    expect(columnsOf(said(['browser -> door: GET /']), ['door'])).toEqual(['browser', 'door'])
    expect(columnsOf([], ['door'])).toEqual(['door'])
    expect(['you', 'browser', 'kafka', 'menu'].map(labelOf)).toEqual(['Check', 'Page', 'Kafka', 'menu'])
  })
  it('puts what’s asked in vain in the same column as if it had been heard', () => {
    expect(columnsOf(said(['menu off', 'you -> door: GET /', 'door -> orders: GET /', 'orders x> menu: GET /']))).toEqual(['you', 'door', 'orders', 'menu'])
  })
  it('says each row as a sentence', () => {
    expect(rowsOf(said(ORDER)).map(r => r.says)).toEqual([
      'The check asks door: POST /api/orders', 'door asks orders: POST /orders', 'orders asks menu: GET /dishes/7', 'menu answers orders: 200',
      'orders tells everyone: an event in placed with the key 17', 'orders answers door: 201', 'door answers the check: 201', 'kitchen hears the event in placed with the key 17',
    ])
  })
  it('makes one row of a question that nobody hears', () => {
    const rows = rowsOf(said(['menu off', 'orders x> menu: GET /dishes/7']))
    expect(rows.map(r => [r.line, r.label, r.bad ?? false])).toEqual([['none', 'switched off', true], ['miss', 'GET /dishes/7', true]])
    expect(rows[1].says).toBe('orders asks menu: GET /dishes/7. menu is off, so nobody answers')
    expect(rowsOf([{ kind: 'ask', id: 1, from: 'orders', to: 'mneu', text: 'GET /' }, { kind: 'unknown', id: 1, from: 'mneu', to: 'orders', ms: 0 }])[0].says).toBe('orders asks mneu: GET /. Nobody is called mneu')
  })
  it('says how long it took only if that matters', () => {
    const reply = ms => rowsOf([{ kind: 'reply', id: 1, from: 'menu', to: 'orders', text: '200', ms }])[0].says
    expect([reply(12), reply(5000)]).toEqual(['menu answers orders: 200', 'menu answers orders: 200, after 5 s'])
    expect(rowsOf([{ kind: 'late', id: 1, from: 'menu', to: 'orders', ms: 500 }, { kind: 'late', id: 2, from: 'menu', to: 'orders', ms: 1540 }]).map(r => r.label)).toEqual(['no answer after 500 ms', 'no answer after 1.5 s'])
  })
  it('keeps the body of what was said, so that it can be opened', () => {
    expect(rowsOf([{ kind: 'ask', id: 1, from: 'you', to: 'orders', text: 'POST /orders', body: { dish: 7 } }])[0].body).toEqual({ dish: 7 })
  })
  it('shows the last request of a check, with what was switched just before it', () => {
    const all = said(['you -> orders: POST /orders', 'you <- orders: 201', 'menu off', 'you -> orders: POST /orders', 'orders x> menu: GET /dishes/7', 'you <- orders: 503'])
    expect(lastPart(all).map(s => s.kind)).toEqual(['stops', 'ask', 'ask', 'off', 'reply'])
    expect(lastPart(said(['kitchen <= placed: 1']))).toHaveLength(1)
    expect(lastPart([])).toEqual([])
  })
})
