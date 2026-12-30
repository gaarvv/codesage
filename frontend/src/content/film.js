// Tools for making the animations that explain an example, one step at a time.
// `on` lists the lines of the example to light up.
import { each } from './language.js'

const lines = on => each(on, v => [v].flat())

/** Builds the frames of a table animation. Each step says what changes. Rows can be `fresh`, `off`, `soft` or `bad`, and columns `hot`. */
export function film(title, cols, rows, as = 'table') {
  let now = { title, cols, rows }
  const frames = []
  const api = {
    step(on, say, change = {}) {
      const { title: t, cols: c, rows: r, ...marks } = typeof change === 'function' ? change(now) : change
      if (marks.on) throw new Error(`“${say}” lights lines with \`on\`, but the lines come first. For rows, it’s \`fresh\`.`)
      now = { title: t ?? now.title, cols: c ?? now.cols, rows: r ?? now.rows }
      frames.push({ on: lines(on), say, ...now, ...marks })
      return api
    },
    done: extra => ({ kind: 'table', as, frames, ...extra }),
  }
  return api
}
export const failing = test => ({ rows }) => ({ off: rows.filter(r => !test(r)).map(r => r.key) })
export const keep = test => ({ rows }) => ({ rows: rows.filter(test) })
export const sortBy = (field, way = 1) => ({ rows }) => ({ rows: [...rows].sort((a, b) => (a[field] > b[field] ? way : a[field] < b[field] ? -way : 0)), hot: [field] })
export const both = (...changes) => now => changes.reduce((all, c) => ({ ...all, ...(typeof c === 'function' ? c({ ...now, ...all }) : c) }), {})

/** Rows that share a value slide together into one. */
export function pile(field, make) {
  return ({ rows }) => {
    const groups = new Map()
    for (const r of rows) groups.set(r[field], [...(groups.get(r[field]) ?? []), r])
    const into = {}
    const merged = [...groups].map(([value, items]) => {
      items.slice(1).forEach(r => { into[r.key] = items[0].key })
      return { key: items[0].key, [field]: value, ...make(items, value) }
    })
    return { rows: merged, into }
  }
}
export const sum = (rows, f) => rows.reduce((n, r) => n + r[f], 0)
export const flow = (stations, frames, extra) => ({ kind: 'flow', stations, frames, ...extra })

/**
 * Named boxes with a value in each, for code that works something out.
 * Every step is [lines, what to say, { name: value }]. Boxes stay until they
 * are set to undefined. `answer` is drawn as the result.
 */
export function watch(...steps) {
  let boxes = {}
  return {
    kind: 'boxes',
    frames: steps.map(([on, say, change = {}]) => {
      boxes = Object.fromEntries(Object.entries({ ...boxes, ...change }).filter(([, v]) => v !== undefined))
      return { on: lines(on), say, boxes, fresh: Object.keys(change) }
    }),
  }
}

/** A value like '@ada' leads to the thing called ada. */
export const points = v => typeof v === 'string' && v.startsWith('@')

/**
 * What is in the memory: names on the left, and the objects they lead to on the right.
 * Every step is [lines, what to say, { names: { a: '@ada' }, things: { ada: ['Ticket', { seat: '12C' }] }, lost: ['ada'] }].
 * Everything stays until it's set to undefined. Nobody leads to what is `lost` any more.
 */
export function memory(...steps) {
  let names = {}
  let things = {}
  const kept = (all, change) => Object.fromEntries(Object.entries({ ...all, ...change }).filter(([, v]) => v !== undefined))
  return {
    kind: 'memory',
    frames: steps.map(([on, say, change = {}]) => {
      names = kept(names, change.names)
      things = kept(things, change.things)
      return {
        on: lines(on), say, fresh: [...Object.keys(change.names ?? {}), ...Object.keys(change.things ?? {})],
        names: Object.entries(names).map(([name, value]) => ({ name, value })),
        things: Object.entries(things).map(([id, [is, parts = {}]]) => ({ id, is, lost: change.lost?.includes(id), parts: Object.entries(parts).map(([name, value]) => ({ name, value })) })),
      }
    }),
  }
}

/** A short way to write a flow: each step is [lines, station, card, what to say, { tone, notes }]. */
export const travel = (stations, ...steps) => flow(stations, steps.map(([on, at, card, say, more]) => ({ on: lines(on), at, card, say, ...more })))

/**
 * A drawing of the example's classes that grows. Each step is [lines, what to say, names of
 * classes]. Those stand out, and stay in the picture from there on.
 */
export function classes(...steps) {
  const show = new Set()
  return { kind: 'classes', frames: steps.map(([on, say, fresh = []]) => { fresh.forEach(n => show.add(n)); return { on: lines(on), say, show: [...show], fresh } }) }
}
