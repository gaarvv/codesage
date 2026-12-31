// Numbers about a running app, the way Micrometer keeps them: counters, timers, gauges and
// summaries, each with labels. Also how they read for Prometheus, which comes by and collects them.
import { Dbl, JArray, JList, Native, num } from '../java/values.js'

export const METRIC_TYPES = ['MeterRegistry', 'SimpleMeterRegistry', 'Counter', 'Timer', 'Gauge', 'DistributionSummary', 'Tags', 'Sample', 'MeterBuilder', 'MeterSearch']
/** The highest value is forgotten again after a while. Otherwise one slow start would stand there for ever. */
const MAX_LASTS = 120_000
const NANO = 1e9
const UNITS = { NANOSECONDS: 1, MICROSECONDS: 1e3, MILLISECONDS: 1e6, SECONDS: 1e9, MINUTES: 60e9, HOURS: 3600e9, DAYS: 86400e9 }

/** The steps of a histogram that Micrometer writes by itself: finer where numbers are small. Between 1 ms and 30 s, in nanoseconds. */
export const STEPS = (() => {
  const all = [1n, 2n, 3n]
  for (let exp = 2n; exp < 64n; exp += 2n) {
    const start = 1n << exp
    const step = start / 3n
    for (let at = start; at < (start << 2n) - step; at += step) all.push(at)
  }
  const between = all.filter(n => n >= 1_000_000n && n <= 30_000_000_000n).map(Number)
  return [1_000_000, ...between, 30_000_000_000].filter((n, i, list) => list.indexOf(n) === i).sort((a, b) => a - b)
})()

/** A name such as harbour.boats reads harbour_boats_total over there. */
export function promName(meter) {
  let name = meter.name
  const unit = meter.kind === 'timer' ? 'seconds' : meter.unit
  if (['counter', 'summary', 'gauge'].includes(meter.kind) && unit && !name.endsWith(unit)) name += `.${unit}`
  if (meter.kind === 'counter' && !/[._]total$/.test(name)) name += '.total'
  if (meter.kind === 'timer' && !name.endsWith('seconds')) name += '.seconds'
  name = name.replace(/\./g, '_').replace(/[^a-zA-Z0-9_:]/g, '_')
  return /^[a-zA-Z_:]/.test(name) ? name : `m_${name}`
}
const label = key => { const name = key.replace(/\./g, '_').replace(/[^a-zA-Z0-9_]/g, '_'); return /^[a-zA-Z]/.test(name) ? name : `m_${name}` }
const quoted = text => text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')

export function installMetrics(rt, { settings, constantly = {} } = {}) {
  const D = v => new Dbl(v)
  const nanosOf = d => Math.round(d.rank * NANO)
  const inUnit = (nanos, unit) => D(nanos / UNITS[unit?.name ?? 'SECONDS'])
  const bad = (message, hint) => rt.raise('IllegalArgumentException', message, hint)

  /** "kind", "ferry", or a Tags, or an array of texts. Gives back a sorted list of [key, value]. */
  function tagsOf(given) {
    const flat = given.flatMap(g => (g instanceof JArray ? g.items : [g]))
    const words = []
    const pairs = []
    for (const g of flat) {
      if (g instanceof Native && g.type === 'Tags') pairs.push(...g.pairs)
      else if (g instanceof JList) pairs.push(...g.items.flatMap(x => x.pairs ?? []))
      else words.push(g)
    }
    if (words.length % 2) bad('size must be even, it is a set of key=value pairs', 'After each label comes its value: "kind", "ferry".')
    if (words.some(w => w === null)) rt.raise('NullPointerException', 'A label or its value is null', 'Give it a word such as "none" instead.')
    for (let i = 0; i < words.length; i += 2) pairs.push([rt.str(words[i]), rt.str(words[i + 1])])
    return pairs
  }
  const sorted = pairs => [...new Map(pairs)].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))

  function createRegistry(type, always = {}) {
    const meters = new Map()
    const registry = new Native(type, { meters, always })
    /** The one with this name and these labels. The first time, it's made. */
    registry.meter = (kind, name, pairs, more = {}) => {
      if (typeof name !== 'string') rt.raise('NullPointerException', 'A number needs a name')
      const tags = sorted([...Object.entries(always), ...pairs])
      const id = `${name}|${tags.map(t => t.join('=')).join('|')}`
      const old = meters.get(id)
      if (old) {
        if (old.kind !== kind) bad(`There is already a registered meter of a different type (${WORDS[old.kind]} vs. ${NAMES[kind]}) with the same name: ${name}`, 'Give one of the two another name.')
        return old
      }
      const twin = [...meters.values()].find(m => m.name === name && m.tags.map(t => t[0]).join() !== tags.map(t => t[0]).join())
      if (twin) rt.log('warn', `The meter (MeterId{name='${name}', tags=[${tags.map(t => `tag(${t.join('=')})`).join(',')}]}) registration has failed: Prometheus requires that all meters with the same name have the same set of tag keys. There is already an existing meter named '${name}' containing tag keys [${twin.tags.map(t => t[0]).join(', ')}]. The meter you are attempting to register has keys [${tags.map(t => t[0]).join(', ')}].`)
      const meter = new Native(NAMES[kind], { kind, name, tags, unit: null, about: null, value: 0, count: 0, total: 0, peaks: [], buckets: null, lost: Boolean(twin), ...more })
      if (kind === 'timer' || kind === 'summary') meter.buckets = bucketsFor(meter)
      meters.set(id, meter)
      return meter
    }
    return registry
  }
  const NAMES = { counter: 'Counter', timer: 'Timer', gauge: 'Gauge', summary: 'DistributionSummary' }
  const WORDS = { counter: 'PrometheusCounter', timer: 'PrometheusTimer', gauge: 'PrometheusGauge', summary: 'PrometheusDistributionSummary' }

  /** The steps of a histogram: those the code asks for, or the settings do. */
  function bucketsFor(meter) {
    const about = what => { const all = settings?.keys().filter(([k]) => k.startsWith(`management.metrics.distribution.${what}.`)).map(([k]) => [k.slice(`management.metrics.distribution.${what}.`.length), settings.find(k)]) ?? []; return all.filter(([k]) => meter.name.toLowerCase().replace(/-/g, '') === k || meter.name.toLowerCase().startsWith(`${k}.`)).sort((a, b) => b[0].length - a[0].length)[0]?.[1] }
    const wanted = about('slo')
    const slo = meter.slo ?? (wanted ? wanted.split(',').map(t => t.trim()).map(t => (meter.kind === 'timer' ? millis(t) * 1e6 : Number(t))) : [])
    const full = meter.kind === 'timer' && (meter.histogram ?? about('percentileshistogram') === 'true')
    const all = [...new Set([...slo, ...(full ? STEPS : [])])].sort((a, b) => a - b)
    return all.length ? all.map(le => ({ le, count: 0 })) : null
  }
  const millis = t => { const [, n, unit = 'ms'] = /^([\d.]+)\s*(ns|us|ms|s|m|h)?$/.exec(t) ?? []; return Number(n) * { ns: 1e-6, us: 1e-3, ms: 1, s: 1000, m: 60_000, h: 3_600_000 }[unit] }

  /** One more value for a timer, in nanoseconds, or for a summary. */
  function record(meter, amount) {
    if (amount < 0) return
    meter.count++
    meter.total += amount
    meter.peaks = meter.peaks.filter(p => rt.now() - p.at < MAX_LASTS && p.amount > amount)
    meter.peaks.push({ at: rt.now(), amount })
    for (const b of meter.buckets ?? []) if (amount <= b.le) b.count++
  }
  const highest = meter => Math.max(0, ...meter.peaks.filter(p => rt.now() - p.at < MAX_LASTS).map(p => p.amount))
  const read = gauge => { try { return num(gauge.ask()) } catch { return NaN } }

  // ---- What Java programs can call ----
  /** gauge(name, number), gauge(name, object, how to read it), and both with labels in between. */
  function gauge(r, name, ...given) {
    const isTags = v => (v instanceof Native && v.type === 'Tags') || (v instanceof JList && v.items[0]?.pairs)
    const pairs = given.length > 1 && isTags(given[0]) ? tagsOf([given.shift()]) : []
    const [from, how] = given
    const ask = how ? () => rt.fn(how)(from) : () => (from instanceof Native ? from.value : from)
    if (!how && !(from instanceof Native)) rt.log('hint', `A gauge only looks at its number, it doesn’t hold on to it. As soon as nobody else does, ${name} shows NaN. Keep an AtomicInteger in a field, and give it that.`)
    r.meter('gauge', name, pairs, { ask })
    return from
  }
  const search = (r, name, must) => new Native('MeterSearch', { r, name, must, pairs: [] })
  rt.extraMethods.MeterRegistry = rt.extraMethods.SimpleMeterRegistry = {
    counter: (r, name, ...tags) => r.meter('counter', name, tagsOf(tags)), timer: (r, name, ...tags) => r.meter('timer', name, tagsOf(tags)), summary: (r, name, ...tags) => r.meter('summary', name, tagsOf(tags)), gauge,
    find: (r, name) => search(r, name, false), get: (r, name) => search(r, name, true),
    getMeters: r => new JList([...r.meters.values()]), clear: r => { r.meters.clear() },
    remove: (r, meter) => { for (const [k, m] of r.meters) if (m === meter) { r.meters.delete(k); return m } return null },
  }
  const CALLED = { counter: 'counter', timer: 'timer', gauge: 'gauge', summary: 'distribution summary' }
  /** Micrometer says about each wish whether it could be granted. */
  function whatIsThere(s, kind) {
    const all = [...s.r.meters.values()]
    const named = all.filter(m => m.name === s.name)
    const kinds = [...new Set(named.map(m => CALLED[m.kind]))]
    const fits = named.filter(m => m.kind === kind)
    return [
      named.length ? `OK: A meter with name '${s.name}' was found.` : `FAIL: No meter with name '${s.name}' was found.`,
      (named.length ? fits : all.filter(m => m.kind === kind)).length ? `OK: Meters with type ${CALLED[kind]} were found.` : named.length ? `FAIL: Expected to find a ${CALLED[kind]}. ${kinds.length > 1 ? `Types found were [${kinds.join(', ')}]` : `The only type found was a ${kinds[0]}`}.` : `FAIL: No meters with type ${CALLED[kind]} were found.`,
      ...s.pairs.map(([k, v]) => {
        const values = [...new Set(fits.flatMap(m => m.tags.filter(t => t[0] === k).map(t => t[1])))]
        if (!values.length) return `FAIL: No meters have the required tag '${k}'.`
        return values.includes(v) ? `OK: A meter with name '${s.name}' has a tag '${k}' with value '${v}'.` : `FAIL: No meters have a tag '${k}' with value '${v}'. ${values.length > 1 ? `Tag values found were [${values.sort().map(x => `'${x}'`).join(', ')}]` : `The only value found was '${values[0]}'`}.`
      }),
    ]
  }
  const found = kind => s => {
    const fits = [...s.r.meters.values()].filter(m => m.name === s.name && m.kind === kind && s.pairs.every(([k, v]) => m.tags.some(t => t[0] === k && t[1] === v)))
    if (fits.length || !s.must) return fits
    return rt.raise('MeterNotFoundException', `Unable to find a meter that matches all the requirements at once. Here's what was found:${whatIsThere(s, kind).map(l => `\n   ${l}`).join('')}`, 'It’s only there once something has counted under this name, with these labels.')
  }
  rt.extraMethods.MeterSearch = {
    tag: (s, k, v) => { s.pairs.push([k, v]); return s }, tags: (s, ...given) => { s.pairs.push(...tagsOf(given)); return s },
    ...Object.fromEntries(['counter', 'timer', 'gauge', 'summary'].flatMap(kind => [[kind, s => found(kind)(s)[0] ?? null], [kind === 'summary' ? 'summaries' : `${kind}s`, s => new JList(found(kind)({ ...s, must: false }))]])),
  }
  const about = { getId: m => new Native('MeterId', { name: m.name, tags: m.tags, show: () => m.name }) }
  rt.extraMethods.MeterId = { getName: i => i.name, getTag: (i, k) => i.tags.find(t => t[0] === k)?.[1] ?? null }
  rt.extraMethods.Counter = {
    ...about, count: m => D(m.value),
    increment: (m, by) => { const n = by === undefined ? 1 : num(by); if (n > 0) m.value += n; else if (n < 0) rt.log('hint', `${m.name} is a counter, and those only go up, so this did nothing. For something that goes up and down, use a gauge.`) },
  }
  const timed = (m, work) => { const began = rt.now(); try { return work() } finally { record(m, Math.round((rt.now() - began) * 1e6)) } }
  rt.extraMethods.Timer = {
    ...about, count: m => m.count, totalTime: (m, unit) => inUnit(m.total, unit), max: (m, unit) => inUnit(highest(m), unit), mean: (m, unit) => inUnit(m.count ? m.total / m.count : 0, unit),
    record: (m, what, unit) => (unit ? record(m, num(what) * UNITS[unit.name]) : what instanceof Native && what.type === 'Duration' ? record(m, nanosOf(what)) : timed(m, () => rt.fn(what)())),
    recordCallable: (m, what) => timed(m, () => rt.fn(what)()), wrap: (m, what) => () => timed(m, () => rt.fn(what)()),
  }
  rt.extraMethods.DistributionSummary = { ...about, record: (m, v) => record(m, num(v)), count: m => m.count, totalAmount: m => D(m.total), max: m => D(highest(m)), mean: m => D(m.count ? m.total / m.count : 0) }
  rt.extraMethods.Gauge = { ...about, value: m => D(read(m)) }
  rt.extraMethods.Sample = { stop: (s, timer) => { const nanos = Math.round((rt.now() - s.began) * 1e6); record(timer, nanos); return nanos } }

  const builder = (kind, name, more = {}) => new Native('MeterBuilder', { kind, name, pairs: [], more })
  const set = change => (b, ...given) => { change(b, ...given); return b }
  rt.extraMethods.MeterBuilder = {
    tag: set((b, k, v) => b.pairs.push(...tagsOf([k, v]))), tags: set((b, ...given) => b.pairs.push(...tagsOf(given))),
    description: set((b, text) => { b.more.about = text }), baseUnit: set((b, unit) => { b.more.unit = unit }),
    publishPercentileHistogram: set((b, on = true) => { b.more.histogram = on }),
    serviceLevelObjectives: set((b, ...steps) => { b.more.slo = steps.flatMap(s => (s instanceof JArray ? s.items : [s])).map(s => (s instanceof Native ? nanosOf(s) : num(s))) }),
    register: (b, r) => r.meter(b.kind, b.name, b.pairs, b.more),
  }
  const start = r => new Native('Sample', { began: rt.now(), r })
  rt.extraStatics.Counter = { builder: name => builder('counter', name) }
  rt.extraStatics.Timer = { builder: name => builder('timer', name), start }
  rt.extraStatics.DistributionSummary = { builder: name => builder('summary', name) }
  rt.extraStatics.Gauge = { builder: (name, from, how) => builder('gauge', name, { ask: how ? () => rt.fn(how)(from) : () => rt.fn(from)() }) }
  rt.extraStatics.Tags = { of: (...given) => new Native('Tags', { pairs: tagsOf(given) }), empty: () => new Native('Tags', { pairs: [] }) }
  rt.extraMethods.Tags = { and: (t, ...given) => new Native('Tags', { pairs: [...t.pairs, ...tagsOf(given)] }) }
  rt.extraConstruct.SimpleMeterRegistry = () => createRegistry('SimpleMeterRegistry')
  Object.assign(rt.also, { SimpleMeterRegistry: ['MeterRegistry'] })

  const registry = createRegistry('MeterRegistry', constantly)

  /** Everything as text, the way Prometheus reads it. `only` picks some names. */
  function forPrometheus(only) {
    const text = v => (v === Infinity ? '+Inf' : v === -Infinity ? '-Inf' : rt.str(D(v)))
    const families = new Map()
    const add = (name, type, about, line) => { if (!families.has(name)) families.set(name, { type, about, lines: [] }); families.get(name).lines.push(line) }
    const labelled = (m, more = []) => { const all = [...m.tags.map(([k, v]) => [label(k), v]), ...more]; return all.length ? `{${all.map(([k, v]) => `${k}="${quoted(v)}"`).join(',')}}` : '' }
    for (const m of [...registry.meters.values()].filter(m => !m.lost).sort((a, b) => (labelled(a) < labelled(b) ? -1 : 1))) {
      const name = promName(m)
      const said = m.about ?? ' '
      if (m.kind === 'counter') { add(name, 'counter', said, `${name}${labelled(m)} ${text(m.value)}`); continue }
      if (m.kind === 'gauge') { add(name, 'gauge', said, `${name}${labelled(m)} ${text(read(m))}`); continue }
      const size = m.kind === 'timer' ? NANO : 1
      const lines = [
        ...(m.buckets ? [...m.buckets.map(b => [b.le / size, b.count]), [Infinity, m.count]].map(([le, count]) => `${name}_bucket${labelled(m, [['le', text(le)]])} ${count}`) : []),
        `${name}_count${labelled(m)} ${m.count}`, `${name}_sum${labelled(m)} ${text(m.total / size)}`,
      ]
      add(name, m.buckets ? 'histogram' : 'summary', said, lines.join('\n'))
      add(`${name}_max`, 'gauge', said, `${name}_max${labelled(m)} ${text(highest(m) / size)}`)
    }
    const plain = (name, f) => (f.type === 'counter' ? name.slice(0, -'_total'.length) : name)
    const picked = [...families].filter(([name, f]) => !only || only.includes(plain(name, f))).sort(([a, f], [b, g]) => (plain(a, f) < plain(b, g) ? -1 : 1))
    return picked.map(([name, f]) => `# HELP ${name} ${f.about.replace(/\\/g, '\\\\').replace(/\n/g, '\\n')}\n# TYPE ${name} ${f.type}\n${f.lines.join('\n')}\n`).join('')
  }

  /** What /actuator/metrics/… says about one name, for all that have these labels. Null if there is none. */
  function inWords(name, pairs = []) {
    const fits = [...registry.meters.values()].filter(m => m.name === name && pairs.every(([k, v]) => m.tags.some(t => t[0] === k && t[1] === v)))
    if (!fits.length) return null
    const [{ kind, unit, about: said }] = fits
    const sum = f => fits.reduce((s, m) => s + f(m), 0)
    const size = kind === 'timer' ? NANO : 1
    const measurements = kind === 'counter' ? [['COUNT', sum(m => m.value)]] : kind === 'gauge' ? [['VALUE', sum(read)]]
      : [['COUNT', sum(m => m.count)], [kind === 'timer' ? 'TOTAL_TIME' : 'TOTAL', sum(m => m.total) / size], ...(kind === 'summary' && fits.some(m => m.buckets) ? [] : [['MAX', Math.max(...fits.map(highest)) / size]])]
    const keys = [...new Set(fits.flatMap(m => m.tags.map(t => t[0])))].filter(k => !pairs.some(p => p[0] === k))
    return {
      name, ...(said && { description: said }), ...((unit || kind === 'timer') && { baseUnit: unit ?? 'seconds' }), measurements: measurements.map(([statistic, value]) => ({ statistic, value })),
      availableTags: keys.map(tag => ({ tag, values: [...new Set(fits.flatMap(m => m.tags.filter(t => t[0] === tag).map(t => t[1])))] })),
    }
  }
  return { registry, record, forPrometheus, inWords, names: () => [...new Set([...registry.meters.values()].map(m => m.name))].sort() }
}
