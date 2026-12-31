// Turns what services said to each other into a drawing: a column for each of them, and a row for each thing.
// The same drawing stands beside the app, below a failed check, and in the lessons.

const LABELS = { you: 'Check', browser: 'Page', kafka: 'Kafka' }
const IN_WORDS = { you: 'The check', browser: 'The page', kafka: 'Kafka' }
const ASKS = ['you', 'browser'] // They stand on the left, and start everything.
const seconds = ms => (ms < 1000 ? `${ms} ms` : `${Math.round(ms / 100) / 10} s`)

export const labelOf = name => LABELS[name] ?? name
const who = (name, first) => { const word = IN_WORDS[name] ?? name; return first ? word : word.replace(/^The /, 'the ') }

/** Each kind of step: how it's drawn, the words on it, and the same as a sentence. */
const KINDS = {
  ask: s => ({ line: 'ask', from: s.from, to: s.to, label: s.text, says: `${who(s.from, true)} asks ${s.to}: ${s.text}` }),
  reply: s => ({ line: 'reply', from: s.from, to: s.to, label: s.text, bad: s.bad, says: `${s.from} answers ${who(s.to)}: ${s.text}${s.ms >= 1000 ? `, after ${seconds(s.ms)}` : ''}` }),
  late: s => ({ line: 'none', at: s.to, label: `no answer after ${seconds(s.ms)}`, bad: true, says: `${who(s.to, true)} stops waiting for ${s.from} after ${seconds(s.ms)}` }),
  lost: s => ({ line: 'lost', from: s.from, to: s.to, label: 'the answer gets lost', bad: true, says: `${s.from} did its work, but its answer never reaches ${who(s.to)}` }),
  event: s => ({ line: 'event', from: s.from, to: 'kafka', label: s.text ? `${s.topic}, key ${s.text}` : s.topic, says: `${who(s.from, true)} tells everyone: an event in ${s.topic}${s.text ? ` with the key ${s.text}` : ''}` }),
  line: s => ({ line: 'event', from: s.from, to: s.to, label: s.text, says: `${s.from} sends ${who(s.to)} over the open line: ${s.text}` }),
  hears: s => ({ line: 'event', from: 'kafka', to: s.to, label: s.again ? `${s.topic}, once more` : s.topic, again: s.again, says: `${s.to} hears the event in ${s.topic}${s.text ? ` with the key ${s.text}` : ''}${s.again ? ' once more' : ''}` }),
  dies: s => ({ line: 'none', at: s.from, label: `${s.from} dies`, bad: true, says: `${s.from} dies in the middle of it` }),
  stops: s => ({ line: 'none', at: s.from, label: 'switched off', bad: true, says: `${s.from} is switched off` }),
  wiped: s => ({ line: 'none', at: s.from, label: 'all its data is gone', bad: true, says: `${s.from} has lost all its data, and starts again with nothing` }),
  starts: s => ({ line: 'none', at: s.from, label: 'switched on', says: `${s.from} is switched on again` }),
}
const NOBODY = { off: s => `${s.from} is off, so nobody answers`, unknown: s => `Nobody is called ${s.from}` }

/** The rows of the drawing. A question that nobody hears is one row, not two. */
export function rowsOf(talk) {
  const missed = new Map(talk.filter(s => s.kind in NOBODY).map(s => [s.id, s]))
  return talk.flatMap((s, i) => {
    if (s.kind in NOBODY) return []
    const row = { key: i, kind: s.kind, body: s.body, ...KINDS[s.kind](s) }
    const miss = s.kind === 'ask' && missed.get(s.id)
    return [miss ? { ...row, line: 'miss', bad: true, says: `${row.says}. ${NOBODY[miss.kind](miss)}` } : row]
  })
}

/** Who gets a column, from left to right. `services` have one even if they said nothing, and Kafka comes last. */
export function columnsOf(talk, services = []) {
  const asking = talk.filter(s => s.kind === 'ask') // In this order, most arrows point to the right.
  const there = new Set([...asking, ...talk].flatMap(s => [s.from, s.to]).filter(Boolean))
  const others = [...there].filter(n => !ASKS.includes(n) && n !== 'kafka' && !services.includes(n))
  return [...ASKS.filter(n => there.has(n)), ...services, ...others, ...(there.has('kafka') ? ['kafka'] : [])]
}

/** From the last request of a check on, with what was switched just before it. */
export function lastPart(talk) {
  const asked = talk.findLastIndex(s => s.kind === 'ask' && ASKS.includes(s.from))
  let from = Math.max(0, asked)
  while (from > 0 && ['stops', 'starts', 'wiped'].includes(talk[from - 1].kind)) from--
  return talk.slice(from)
}
