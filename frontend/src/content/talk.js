// Writes down who said what to whom, for the lessons. Each thing is one line:
//
//   orders -> menu: GET /dishes/7     a question
//   orders <- menu: 200               its answer
//   orders x> menu: GET /dishes/7     a question that nobody hears
//   orders <x menu                    an answer that gets lost
//   orders .. menu: 1000              no answer after so many milliseconds
//   sales ~> page: 412 left           something sent over a line that stays open
//   orders => placed: 17              an event in `placed`, with the key 17
//   kitchen <= placed: 17             somebody hears it
//   menu off, menu on, menu dies
import { each } from './language.js'

const LINE = /^([\w-]+) (->|<-|x>|<x|\.\.|~>|=>|<=) ([\w-]+)(?:: (.+))?$/
const STATE = { off: 'stops', on: 'starts', dies: 'dies' }

/** What the engines would have noted down. */
export function said(lines) {
  let id = 0
  const open = [] // questions without an answer
  const answered = (from, to) => { const at = open.findLastIndex(q => q.from === from && q.to === to); if (at < 0) throw new Error(`${from} never asked ${to}`); return open.splice(at, 1)[0].id }
  return lines.flatMap(line => {
    const [, state, what] = line.match(/^([\w-]+) (off|on|dies)$/) ?? []
    if (state) return [{ kind: STATE[what], from: state }]
    const [, a, sign, b, text = ''] = line.match(LINE) ?? []
    if (!a) throw new Error(`This isn’t something that services say: ${line}`)
    if (sign === '->') { open.push({ from: a, to: b, id: ++id }); return [{ kind: 'ask', id, from: a, to: b, text }] }
    if (sign === 'x>') return [{ kind: 'ask', id: ++id, from: a, to: b, text }, { kind: 'off', id, from: b, to: a, ms: 0 }]
    if (sign === '~>') return [{ kind: 'line', from: a, to: b, text }]
    if (sign === '=>') return [{ kind: 'event', from: a, to: 'kafka', topic: b, text }]
    if (sign === '<=') return [{ kind: 'hears', from: 'kafka', to: a, topic: b, text: text.replace(/,? ?once more$/, ''), again: text.endsWith('once more') }]
    const reply = { id: answered(a, b), from: b, to: a, text }
    if (sign === '<-') return [{ kind: 'reply', ...reply, bad: Number(text.split(' ')[0]) >= 400 }]
    return [sign === '<x' ? { kind: 'lost', ...reply } : { kind: 'late', ...reply, text: '', ms: Number(text) }]
  })
}

/** Each step is [lines of the example, what to say, …what they say to each other]. */
export function talk(services, ...steps) {
  let count = 0
  return {
    kind: 'talk', services, talk: said(steps.flatMap(([, , ...lines]) => lines)),
    frames: steps.map(([on, say, ...lines]) => { count += lines.length; return { on: each(on, v => [v].flat()), say, shown: count } }),
  }
}
