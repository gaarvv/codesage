// AssertJ: assertThat(price).isEqualTo(3), with what it says when that isn't so.
import { JavaError } from '../java/parser.js'
import { Chr, Dbl, JArray, JList, JMap, JObj, JOptional, JSet, JView, Native, num, Thrown } from '../java/values.js'


export function installThat(rt) {
  const { raise } = rt
  const isDay = v => v instanceof Native && v.type in rt.time
  /** How a value is written in a message: texts in quotes, and lists piece by piece. */
  function show(v) {
    if (typeof v === 'string') return `"${v}"`
    if (v instanceof Chr) return `'${v.v}'`
    if (v instanceof Native && v.type === 'Tuple') return `(${v.items.map(show).join(', ')})`
    if (isDay(v) && /^(Local|Instant)/.test(v.type)) return `${rt.str(v)} (java.time.${v.type})`
    if (v instanceof JMap) return `{${rt.library.mapEntries(v).map(entry).join(', ')}}`
    return isRow(v) ? list(rowOf(v)) : rt.str(v)
  }
  const entry = e => `${show(e.key)}=${show(e.value)}`
  const list = all => `[${all.map(show).join(', ')}]`
  const isRow = v => [JList, JSet, JView, JArray].some(kind => v instanceof kind)
  const rowOf = v => (v instanceof JArray ? v.items : [...rt.library.itemsOf(v)])
  const simple = v => rt.nameOf(v).split(/[.$]/).pop()
  const own = v => rt.fn(v)
  const isNumber = v => typeof v === 'number' || v instanceof Dbl
  const same = (a, b) => (a instanceof Native && a.type === 'Tuple' ? b.items?.length === a.items.length && a.items.every((x, i) => same(x, b.items[i])) : rt.equals(a, b) || (isNumber(a) && isNumber(b) && num(a) === num(b)))

  const complain = kind => (a, text) => raise(kind, `${a.about ? `[${a.about}] ` : ''}\n${text}`)
  const wrong = complain('AssertionError')
  const differs = complain('AssertionFailedError')
  const unequal = (a, want) => differs(a, `expected: ${show(want)}\n but was: ${show(a.of)}`)
  const said = (a, what, want, end = '\n') => wrong(a, `Expecting actual:\n  ${show(a.of)}\n${what}:\n  ${want}${end}`)
  const there = a => (a.of === null ? wrong(a, 'Expecting actual not to be null') : a.of)
  const items = a => rowOf(there(a))
  const sizeOf = v => (typeof v === 'string' ? v.length : v instanceof JMap ? v.data.size : rowOf(v).length)
  const order = (a, b) => rt.compare(a.of, b)
  const compares = (fits, what, end) => (a, b) => { there(a); if (!fits(order(a, b))) said(a, what, show(b), end) }
  /** Which of `want` aren't in `have`, one for one. */
  const without = (want, have) => { const left = [...have]; return want.filter(w => { const at = left.findIndex(h => same(h, w)); if (at >= 0) left.splice(at, 1); return at < 0 }) }
  const messageOf = a => a.of.message ?? null
  const behind = a => `\n\nThrowable that failed the check:\n\n${rt.str(a.of)}\n`
  const caught = run => { try { rt.fn(run)(); return null } catch (e) { if (!(e instanceof Thrown)) throw e; return e.obj } }
  const isOne = (v, type) => rt.fits(v, { name: type.cls?.name ?? type.name, args: [], dims: 0 })
  const longOf = type => rt.nameOf(type)
  const make = (of, more) => new Native('Assert', { of, about: null, ...more })

  const checks = {
    isEqualTo(a, b) { if (!same(a.of, b)) unequal(a, b) },
    isNotEqualTo(a, b) { if (same(a.of, b)) said(a, 'not to be equal to', show(b)) },
    isNull(a) { if (a.of !== null) unequal(a, null) },
    isNotNull: there,
    isSameAs(a, b) { if (a.of !== b) wrong(a, `Expecting actual:\n  ${show(a.of)}\nand:\n  ${show(b)}\nto refer to the same object`) },
    isNotSameAs(a, b) { if (a.of === b) wrong(a, `Expected not same: ${show(b)}`) },
    isInstanceOf(a, type) {
      there(a)
      if (isOne(a.of, type)) return
      if (a.isThrown) wrong(a, `Expecting actual throwable to be an instance of:\n  ${longOf(type)}\nbut was:\n  ${rt.str(a.of)}\n`)
      said(a, 'to be an instance of', `${longOf(type)}\nbut was instance of:\n  ${rt.nameOf(a.of)}`, '')
    },
    isIn(a, ...all) { const some = all.length === 1 && isRow(all[0]) ? rowOf(all[0]) : all; if (!some.some(x => same(x, a.of))) said(a, 'to be in', list(some)) },
    satisfies(a, ...rules) {
      const failed = rules.map(r => caught(() => own(r)(a.of))).filter(Boolean)
      if (failed.length) raise('AssertJMultipleFailuresError', `\nMultiple Failures (${failed.length} failure${failed.length === 1 ? '' : 's'})\n${failed.map((e, i) => `-- failure ${i + 1} --${(e.message ?? rt.str(e)).replace(/^\n?/, '\n')}`).join('\n')}`)
    },
    matches(a, by) {
      if (typeof by === 'string') { if (!new RegExp(`^(?:${by})$`, 's').test(there(a))) said(a, 'to match pattern', show(by), '') } else if (own(by)(a.of) !== true) said(a, 'to match given predicate.', '', '')
    },

    isTrue(a) { there(a); if (a.of !== true) differs(a, 'Expecting value to be true but was false') },
    isFalse(a) { there(a); if (a.of !== false) differs(a, 'Expecting value to be false but was true') },

    isGreaterThan: compares(n => n > 0, 'to be greater than'), isGreaterThanOrEqualTo: compares(n => n >= 0, 'to be greater than or equal to'), isLessThan: compares(n => n < 0, 'to be less than', ' '), isLessThanOrEqualTo: compares(n => n <= 0, 'to be less than or equal to', ' '),
    isBetween(a, from, to) { there(a); if (order(a, from) < 0 || order(a, to) > 0) said(a, 'to be between', list([from, to])) },
    isZero(a) { if (num(there(a)) !== 0) unequal(a, a.of instanceof Dbl ? new Dbl(0) : 0) },
    isPositive(a) { if (!(num(there(a)) > 0)) said(a, 'to be greater than', show(a.of instanceof Dbl ? new Dbl(0) : 0)) },
    isNegative(a) { if (!(num(there(a)) < 0)) said(a, 'to be less than', show(a.of instanceof Dbl ? new Dbl(0) : 0), ' ') },
    isCloseTo(a, b, { most }) {
      const off = Math.abs(num(there(a)) - num(b))
      const plain = n => rt.str(a.of instanceof Dbl ? new Dbl(Number(n.toPrecision(15))) : n)
      if (off > num(most)) said(a, 'to be close to', `${show(b)}\nby less than ${rt.str(most)} but difference was ${plain(off)}.\n(a difference of exactly ${rt.str(most)} being considered valid)`, '')
    },
    isBefore: compares(n => n < 0, 'to be strictly before'), isAfter: compares(n => n > 0, 'to be strictly after'), isBeforeOrEqualTo: compares(n => n <= 0, 'to be before or equal to'), isAfterOrEqualTo: compares(n => n >= 0, 'to be after or equal to'),

    startsWith(a, b) { if (!there(a).startsWith(b)) said(a, 'to start with', show(b)) },
    endsWith(a, b) { if (!there(a).endsWith(b)) said(a, 'to end with', show(b)) },
    isBlank(a) { if (a.of !== null && a.of.trim()) wrong(a, `Expecting blank but was: ${show(a.of)}`) },
    isNotBlank(a) { if (a.of === null || !a.of.trim()) wrong(a, `Expecting not blank but was: ${show(a.of)}`) },
    isEqualToIgnoringCase(a, b) { if (a.of?.toLowerCase() !== b?.toLowerCase()) said(a, 'to be equal to', `${show(b)}\nwhen ignoring case differences`) },

    contains(a, ...want) {
      there(a)
      if (typeof a.of === 'string') {
        const gone = want.filter(w => !a.of.includes(rt.str(w)))
        return gone.length ? said(a, 'to contain', want.length === 1 ? show(want[0]) : `${list(want)}\nbut could not find:\n  ${list(gone)}`, ' ') : undefined
      }
      if (a.of instanceof JOptional) return a.of.value === null ? wrong(a, `Expecting Optional to contain:\n  ${show(want[0])}\nbut was empty.`) : same(a.of.value, want[0]) ? undefined : differs(a, `Expecting actual:\n  ${rt.str(a.of)}\nto contain:\n  ${show(want[0])}\nbut did not.`)
      const have = items(a)
      const gone = want.filter(w => !have.some(h => same(h, w)))
      return gone.length ? wrong(a, `Expecting ${simple(a.of)}:\n  ${show(a.of)}\nto contain:\n  ${list(want)}\nbut could not find the following element(s):\n  ${list(gone)}\n`) : undefined
    },
    doesNotContain(a, ...bad) {
      if (typeof there(a) === 'string') return bad.some(b => a.of.includes(rt.str(b))) ? said(a, 'not to contain', show(bad[0])) : undefined
      const found = bad.filter(b => items(a).some(h => same(h, b)))
      return found.length ? wrong(a, `Expecting\n  ${show(a.of)}\nnot to contain\n  ${list(bad)}\nbut found\n  ${list(found)}\n`) : undefined
    },
    isEmpty(a) {
      there(a)
      if (a.of instanceof JOptional) return a.of.value === null ? undefined : wrong(a, `Expecting an empty Optional but was containing value: ${show(a.of.value)}`)
      return sizeOf(a.of) ? wrong(a, `Expecting empty but was: ${show(a.of)}`) : undefined
    },
    isNotEmpty(a) { there(a); if (a.of instanceof JOptional) return checks.isPresent(a); return sizeOf(a.of) ? undefined : wrong(a, 'Expecting actual not to be empty') },
    hasSize(a, n) { there(a); if (sizeOf(a.of) !== n) wrong(a, `Expected size: ${n} but was: ${sizeOf(a.of)} in:\n${show(a.of)}`) },
    isPresent(a) { if (there(a).value === null) wrong(a, 'Expecting Optional to contain a value but it was empty.') },

    containsExactly(a, ...want) {
      const have = items(a)
      if (have.length === want.length && have.every((h, i) => same(h, want[i]))) return
      const [gone, extra] = [without(want, have), without(have, want)]
      const head = `Expecting actual:\n  ${show(a.of)}\nto contain exactly (and in same order):\n  ${list(want)}\n`
      if (gone.length && extra.length) differs(a, `${head}but some elements were not found:\n  ${list(gone)}\nand others were not expected:\n  ${list(extra)}\n`)
      if (gone.length) differs(a, `${head}but could not find the following elements:\n  ${list(gone)}\n`)
      if (extra.length) differs(a, `${head}but some elements were not expected:\n  ${list(extra)}\n`)
      differs(a, `${head}but there were differences at these indexes:\n${have.map((h, i) => (same(h, want[i]) ? null : `  - element at index ${i}: expected ${show(want[i])} but was ${show(h)}`)).filter(Boolean).join('\n')}\n`)
    },
    containsExactlyInAnyOrder(a, ...want) {
      const [gone, extra] = [without(want, items(a)), without(items(a), want)]
      if (!gone.length && !extra.length) return
      const head = `Expecting actual:\n  ${show(a.of)}\nto contain exactly in any order:\n  ${list(want)}\n`
      wrong(a, gone.length && extra.length ? `${head}elements not found:\n  ${list(gone)}\nand elements not expected:\n  ${list(extra)}\n` : gone.length ? `${head}but could not find the following elements:\n  ${list(gone)}\n` : `${head}but the following elements were unexpected:\n  ${list(extra)}\n`)
    },
    containsOnly(a, ...want) {
      const have = items(a)
      const [gone, extra] = [want.filter(w => !have.some(h => same(h, w))), have.filter(h => !want.some(w => same(h, w)))]
      if (!gone.length && !extra.length) return
      const head = `Expecting ArrayList:\n  ${show(a.of)}\nto contain only:\n  ${list(want)}\n`
      wrong(a, gone.length && extra.length ? `${head}element(s) not found:\n  ${list(gone)}\nand element(s) not expected:\n  ${list(extra)}\n` : gone.length ? `${head}but could not find the following element(s):\n  ${list(gone)}\n` : `${head}but the following element(s) were unexpected:\n  ${list(extra)}\n`)
    },
    containsKey(a, k) { if (!rt.library.mapEntries(there(a)).some(e => same(e.key, k))) said(a, 'to contain key', show(k), '') },
    doesNotContainKey(a, k) { if (rt.library.mapEntries(there(a)).some(e => same(e.key, k))) said(a, 'not to contain key', show(k), '') },
    containsEntry(a, key, value) {
      const found = rt.library.mapEntries(there(a)).find(e => same(e.key, key))
      if (found && same(found.value, value)) return
      wrong(a, `Expecting map:\n  ${show(a.of)}\nto contain entries:\n  [${entry({ key, value })}]\nbut ${found ? `the following map entries had different values:\n  [${entry(found)} (expected: ${show(value)})]` : `could not find the following map entries:\n  [${entry({ key, value })}]`}`)
    },
    allMatch(a, rule) { const bad = items(a).filter(x => own(rule)(x) !== true); if (bad.length) wrong(a, `Expecting all elements of:\n  ${show(a.of)}\nto match given predicate but ${bad.length === 1 ? 'this element' : 'these elements'} did not:\n  ${bad.length === 1 ? show(bad[0]) : list(bad)}`) },
    anyMatch(a, rule) { if (!items(a).some(x => own(rule)(x) === true)) wrong(a, `Expecting any elements of:\n  ${show(a.of)}\nto match given predicate but none did.`) },
    noneMatch(a, rule) { const bad = items(a).filter(x => own(rule)(x) === true); if (bad.length) wrong(a, `Expecting no elements of:\n  ${show(a.of)}\nto match given predicate but ${bad.length === 1 ? 'this element' : 'these elements'} did:\n  ${bad.length === 1 ? show(bad[0]) : list(bad)}`) },
    allSatisfy(a, rule) {
      const bad = items(a).map(x => [x, caught(() => own(rule)(x))]).filter(([, e]) => e)
      if (bad.length) wrong(a, `Expecting all elements of:\n  ${show(a.of)}\nto satisfy given requirements, but these elements did not:\n\n${bad.map(([x, e]) => `${show(x)}\nerror: ${rt.str(e)}`).join('\n\n')}`)
    },

    hasMessage(a, text) { if (messageOf(a) !== text) differs(a, `Expecting message to be:\n  ${show(text)}\nbut was:\n  ${show(messageOf(a))}${behind(a)}`) },
    hasMessageContaining(a, text) { if (!messageOf(a)?.includes(text)) wrong(a, `Expecting throwable message:\n  ${show(messageOf(a))}\nto contain:\n  ${show(text)}\nbut did not.${behind(a)}`) },
    hasMessageStartingWith(a, text) { if (!messageOf(a)?.startsWith(text)) wrong(a, `Expecting actual:\n  ${show(messageOf(a))}\nto start with:\n  ${show(text)}\n`) },
    hasCauseInstanceOf(a, type) { const { cause } = a.of; if (!cause || !isOne(cause, type)) wrong(a, `Expecting a throwable with cause being an instance of:\n  ${longOf(type)}\nbut ${cause ? `was an instance of:\n  ${rt.nameOf(cause)}` : 'current throwable has no cause.'}${behind(a)}`) },
    hasNoCause(a) { if (a.of.cause) wrong(a, `Expecting a throwable without a cause, but current throwable was:\n  ${rt.str(a.of.cause)}`) },
    doesNotThrowAnyException(a) { if (a.of !== null) wrong(a, `Expecting code not to raise a throwable but caught\n  "${rt.str(a.of)}"`) },
  }
  checks.hasValue = checks.contains
  const changes = {
    as: (a, text, ...more) => { a.about = more.length ? rt.library.statics.String.format(text, ...more) : text; return a },
    extracting(a, ...ways) {
      const each = v => ways.map(w => (typeof w === 'string' ? partOf(v, w) : own(w)(v)))
      const take = v => { const all = each(v); return all.length === 1 ? all[0] : new Native('Tuple', { items: all }) }
      return make(isRow(a.of) ? rt.library.construct.ArrayList(listOf(rowOf(a.of).map(take))) : take(there(a)), { about: a.about })
    },
    filteredOn: (a, rule) => make(listOf(items(a).filter(x => own(rule)(x) === true)), { about: a.about }),
    first: a => make(items(a).length ? items(a)[0] : wrong(a, 'Expecting actual not to be empty')), last: a => make(items(a).length ? items(a).at(-1) : wrong(a, 'Expecting actual not to be empty')),
    element: (a, i) => make(i < items(a).length ? items(a)[i] : wrong(a, `Expecting actual to have an element at index ${i} but it has ${items(a).length}`)),
    get: a => (checks.isPresent(a), make(a.of.value)),
    cause: a => make(a.of.cause ?? null, { isThrown: true }),
    message: a => make(messageOf(a)),
  }
  changes.describedAs = changes.as
  const listOf = all => { const out = rt.library.construct.ArrayList(); out.items.push(...all); return out }
  function partOf(v, name) {
    const getter = v instanceof JObj && [name, `get${name[0].toUpperCase()}${name.slice(1)}`].find(n => rt.findMethods(v.cls, n).length || (v.cls.kind === 'record' && v.cls.components.some(c => c.name === n)))
    if (getter) return rt.invoke(v, getter, [])
    if (v instanceof JObj && name in v.f) return v.f[name]
    throw new JavaError(`There is no ${name} in ${rt.nameOf(v)} to extract`, rt.line, 'A method reference such as Fare::city is safer, as Java looks at it before anything runs.')
  }
  rt.extraMethods.Assert = { ...Object.fromEntries(Object.entries(checks).map(([name, f]) => [name, (a, ...given) => { f(a, ...given); return a }])), ...changes }
  const start = {
    assertThat: v => make(v, { isThrown: v instanceof JObj && rt.isA(v.cls, 'Throwable') }),
    assertThatThrownBy: run => { const of = caught(run); return of === null ? raise('AssertionError', '\nExpecting code to raise a throwable.') : make(of, { isThrown: true }) },
    assertThatCode: run => make(caught(run), { isThrown: true }),
    tuple: (...all) => new Native('Tuple', { items: all }), within: most => new Native('Offset', { most }),
  }
  Object.assign(rt.extraCalls, start)
  rt.extraStatics.Assertions = { ...rt.extraStatics.Assertions, ...start }
  return start
}
