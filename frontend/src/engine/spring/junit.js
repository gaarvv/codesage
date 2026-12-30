// Runs JUnit tests written by the learner: tests, their cases, what comes before and after them,
// and the assertions. The stand-ins are in mockito.js, and what Spring adds is in slices.js.
import { JavaError } from '../java/parser.js'
import { called, Chr, ClassRef, Dbl, didYouMean, JArray, JObj, JStream, Native, num, showType, Thrown } from '../java/values.js'
import { fromJson } from './json.js'

export const JUNIT_ANNOTATIONS = ['Test', 'BeforeEach', 'AfterEach', 'BeforeAll', 'AfterAll', 'DisplayName', 'Disabled', 'Nested', 'Tag', 'RepeatedTest', 'ParameterizedTest', 'ValueSource', 'CsvSource', 'NullSource', 'EmptySource', 'NullAndEmptySource', 'EnumSource', 'MethodSource', 'ExtendWith']
export const JUNIT_TYPES = ['Arguments', 'Assertions', 'RepetitionInfo', 'TestInfo']
const KINDS = ['Test', 'RepeatedTest', 'ParameterizedTest']

const mark = (x, name) => x?.annotations?.find(a => a.name === name) ?? null
/** Is this a class with tests in it? A class around one with @Nested is one as well. */
export const isTestClass = cls => !cls.native && !cls.library && cls.kind === 'class' && (cls.methods.some(m => KINDS.some(k => mark(m, k))) || cls.nested.some(n => mark(n, 'Nested') && isTestClass(n)))

export function installJunit(rt, { constant, valueOf }) {
  const { raise } = rt
  const quote = v => (v === null ? '<null>' : `<${rt.str(v)}>`)
  /** Two things that look the same, but aren't: then it helps to see which is which. */
  const both = (a, b) => {
    if (a === null || b === null || rt.str(a) !== rt.str(b)) return [quote(a), quote(b)]
    const which = v => `${rt.nameOf(v)}@${(typeof v === 'object' ? rt.identity(v) : 0).toString(16)}<${rt.str(v)}>`
    return [which(a), which(b)]
  }
  const words = message => (typeof message === 'function' || message instanceof JObj ? rt.fn(message)() : message ?? null)
  const wrong = (message, text) => raise('AssertionFailedError', words(message) ? `${words(message)} ==> ${text}` : text)
  const differ = (message, a, b) => { const [x, y] = both(a, b); return wrong(message, `expected: ${x} but was: ${y}`) }
  const isNumber = v => typeof v === 'number' || v instanceof Dbl || v instanceof Chr
  const same = (a, b) => rt.equals(a, b) || (isNumber(a) && isNumber(b) && !(a instanceof Chr) === !(b instanceof Chr) && num(a) === num(b))
  /** assertEquals(0.3, sum, 0.001): the third may be how far off it's allowed to be, or a message. */
  const parted = (a, b, x, y) => (isNumber(x) && isNumber(a) && isNumber(b) ? { off: num(x), message: y } : { off: null, message: x })
  function thrownBy(run) {
    try { return { value: rt.fn(run)() } } catch (e) { if (!(e instanceof Thrown)) throw e; return { e } }
  }
  const expects = exact => (type, run, message) => {
    if (!(type instanceof ClassRef)) throw new JavaError('assertThrows needs the class of the exception first', rt.line, 'Write assertThrows(SeatTakenException.class, () -> … ).')
    const { e } = thrownBy(run)
    if (!e) return wrong(message, `Expected ${rt.nameOf(type)} to be thrown, but nothing was thrown.`)
    if (exact ? e.obj.cls.name === (type.cls?.name ?? type.name) : rt.isA(e.obj.cls, type.cls?.name ?? type.name)) return e.obj
    return raise('AssertionFailedError', `${words(message) ? `${words(message)} ==> ` : ''}Unexpected exception type thrown, expected: <${rt.nameOf(type)}> but was: <${rt.nameOf(e.obj)}>`)
  }
  const rows = v => (v instanceof JArray ? v.items : [...rt.library.itemsOf(v)])
  const sameRows = (what, starts) => (a, b, message) => {
    if (a === b) return undefined
    if (a === null || b === null) return wrong(message, `${starts}expected ${what} was ${a === null ? '<null>' : 'not <null>'}`)
    const [x, y] = [rows(a), rows(b)]
    const at = x.findIndex((v, i) => i < y.length && !same(v, y[i]))
    if (what === 'array' && x.length !== y.length) return wrong(message, `array lengths differ, expected: <${x.length}> but was: <${y.length}>`)
    if (at >= 0) { const [p, q] = both(x[at], y[at]); return wrong(message, `${what} contents differ at index [${at}], expected: ${p} but was: ${q}`) }
    return x.length === y.length ? undefined : wrong(message, `iterable lengths differ, expected: <${x.length}> but was: <${y.length}>`)
  }
  const assertions = {
    assertEquals(want, got, x, y) { const { off, message } = parted(want, got, x, y); if (off === null ? !same(want, got) : !(Math.abs(num(want) - num(got)) <= off)) differ(message, want, got) },
    assertNotEquals(a, b, x, y) { const { off, message } = parted(a, b, x, y); if (off === null ? same(a, b) : Math.abs(num(a) - num(b)) <= off) wrong(message, `expected: not equal but was: ${quote(b)}`) },
    assertTrue: (v, message) => { if ((typeof v === 'function' ? v() : v) !== true) wrong(message, 'expected: <true> but was: <false>') },
    assertFalse: (v, message) => { if ((typeof v === 'function' ? v() : v) !== false) wrong(message, 'expected: <false> but was: <true>') },
    assertNull: (v, message) => { if (v !== null) wrong(message, `expected: <null> but was: ${quote(v)}`) },
    assertNotNull: (v, message) => { if (v === null) wrong(message, 'expected: not <null>') },
    assertSame: (a, b, message) => { if (a !== b) differ(message, a, b) },
    assertNotSame: (a, b, message) => { if (a === b) wrong(message, `expected: not same but was: ${quote(b)}`) },
    assertArrayEquals: sameRows('array', ''), assertIterableEquals: sameRows('iterable', ''),
    assertInstanceOf(type, v, message) { if (v !== null && rt.fits(v, { name: type.cls?.name ?? type.name, args: [], dims: 0 })) return v; return wrong(message, `Unexpected ${v === null ? 'null value' : 'type'}, expected: <${rt.nameOf(type)}> but was: <${v === null ? 'null' : rt.nameOf(v)}>`) },
    assertThrows: expects(false), assertThrowsExactly: expects(true),
    assertDoesNotThrow(run, message) { const { e, value } = thrownBy(run); return e ? raise('AssertionFailedError', `${words(message) ? `${words(message)} ==> ` : ''}Unexpected exception thrown: ${rt.str(e.obj)}`) : value },
    assertAll(...all) {
      const title = typeof all[0] === 'string' ? all.shift() : 'Multiple Failures'
      const failed = all.flatMap(v => (typeof v === 'function' || v instanceof JObj ? [v] : rows(v))).map(run => thrownBy(run).e).filter(Boolean)
      if (failed.length) rt.throwObject(rt.makeException('MultipleFailuresError', `${title} (${failed.length} failure${failed.length === 1 ? '' : 's'})\n${failed.map(e => `\t${rt.str(e.obj)}`).join('\n')}`, { suppressed: failed.map(e => e.obj) }), failed[0].line)
    },
    assertTimeout(most, run, message) { const began = rt.now(); const value = rt.fn(run)(); const took = rt.now() - began; return took > most.rank * 1000 ? wrong(message, `execution exceeded timeout of ${most.rank * 1000} ms by ${took - most.rank * 1000} ms`) : value },
    fail: message => raise('AssertionFailedError', words(message)),
  }
  Object.assign(rt.extraCalls, assertions, { arguments: (...a) => new Native('Arguments', { items: a }) })
  rt.extraStatics.Assertions = { ...rt.extraStatics.Assertions, ...assertions }
  rt.extraStatics.Arguments = { of: (...a) => new Native('Arguments', { items: a }), arguments: (...a) => new Native('Arguments', { items: a }) }
  rt.extraMethods.RepetitionInfo = { getCurrentRepetition: r => r.now, getTotalRepetitions: r => r.all }
  rt.extraMethods.TestInfo = { getDisplayName: i => i.name }

  // ---- The cases of a test with @ParameterizedTest ----
  const config = (text, line, hint) => { throw new JavaError(text, line, hint) }
  const listed = v => (v === undefined ? [] : v.t === 'array' ? v.items : [v])
  /** One line of @CsvSource. 'Rye, New' is one value, nothing at all is null, and '' is an empty text. */
  function cells(line, delimiter, nulls) {
    const out = []
    let at = 0
    const skip = () => { while (line[at] === ' ' || line[at] === '\t') at++ }
    for (;;) {
      skip()
      if (line[at] === '\'') {
        let text = ''
        for (at++; at < line.length; at++) { if (line[at] !== '\'') text += line[at]; else if (line[at + 1] === '\'') { text += '\''; at++ } else break }
        at++
        skip()
        out.push(text)
      } else {
        const end = line.indexOf(delimiter, at)
        const text = line.slice(at, end < 0 ? undefined : end).trim()
        at = end < 0 ? line.length : end
        out.push(text === '' || nulls.includes(text) ? null : text)
      }
      if (!line.startsWith(delimiter, at)) return out
      at += delimiter.length
    }
  }
  const text = s => ({ text: s })
  function casesOf(cls, m) {
    const out = []
    const [first] = m.params
    for (const a of m.annotations) {
      const { args } = a
      if (a.name === 'ValueSource') {
        const [kind] = Object.keys(args)
        if (!kind || kind === 'value') config('@ValueSource needs to know of which kind the values are', a.line, 'Write @ValueSource(ints = {1, 2}) or @ValueSource(strings = {"a", "b"}).')
        out.push(...listed(args[kind]).map(v => [valueOf(v, cls)]).map(([v]) => [kind === 'strings' ? text(v) : v]))
      }
      if (a.name === 'NullSource' || a.name === 'NullAndEmptySource') out.push([null])
      if (a.name === 'EmptySource' || a.name === 'NullAndEmptySource') out.push([first.type.name === 'String' ? text('') : fromJson(rt, [], first.type)])
      if (a.name === 'CsvSource') {
        const block = args.textBlock && constant(args.textBlock)
        const lines = block !== undefined ? block.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')) : listed(args.value).map(constant)
        const delimiter = constant(args.delimiterString) ?? (args.delimiter ? String(rt.str(valueOf(args.delimiter, cls))) : ',')
        out.push(...lines.map(l => cells(l, delimiter, listed(args.nullValues).map(constant)).map(v => (v === null ? null : text(v)))))
      }
      if (a.name === 'EnumSource') {
        const home = rt.classes.get(args.value?.name ?? first?.type.name)
        if (home?.kind !== 'enum') config('@EnumSource needs an enum', a.line, 'Write @EnumSource(Status.class), or give the test one parameter of that type.')
        const names = listed(args.names).map(constant)
        const odd = names.find(n => !home.constants.some(c => c.name === n))
        if (odd) config(`${called(home)} has no ${odd}`, a.line, didYouMean(odd, home.constants.map(c => c.name)))
        const without = constant(args.mode) === 'EXCLUDE'
        rt.ready(home)
        out.push(...home.constants.filter(c => !names.length || names.includes(c.name) !== without).map(c => [home.statics[c.name]]))
      }
      if (a.name === 'MethodSource') for (const id of listed(args.value).length ? listed(args.value).map(constant) : [m.name]) {
        const from = rt.findMethods(cls, id).find(x => !x.params.length)
        if (!from) config(`Could not find factory method [${id}] in class [${called(cls)}]`, a.line, `Write a static method ${id}() that gives back a Stream or a List.`)
        if (!from.mods.has('static')) config(`Factory method ${id}() must be static`, from.line, 'JUnit asks it before there is a test object.')
        const got = rt.invokeMethod(null, from, [])
        out.push(...(got instanceof JArray ? got.items : rows(got instanceof JStream ? rt.invoke(got, 'toList', []) : got)).map(v => (v instanceof Native && v.type === 'Arguments' ? v.items : v instanceof JArray ? v.items : [v])).map(row => row.map(v => (typeof v === 'string' ? text(v) : v))))
      }
    }
    if (!out.length) config(`Configuration error: You must configure at least one set of arguments for this @ParameterizedTest`, m.line, 'Give it a source above the method, such as @CsvSource({"5, 0", "6, 7"}).')
    return out
  }
  const isGiven = v => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype
  /** A text from a source, as the type that the parameter wants. */
  function converted(v, p, i) {
    if (!isGiven(v)) {
      if (v === null && /^[a-z]/.test(p.type.name) && !p.type.dims) raise('ParameterResolutionException', `Error converting parameter at index ${i}: Cannot convert null to primitive value of type ${p.type.name}`)
      return v === null || rt.fits(v, p.type) ? rt.coerce(v, p.type, p.line) : raise('ParameterResolutionException', `Error converting parameter at index ${i}: No built-in converter for source type ${rt.nameOf(v)} and target type ${showType(p.type)}`)
    }
    if (p.type.name === 'String' || p.type.name === 'Object') return v.text
    try { return fromJson(rt, v.text, p.type) } catch (e) {
      if (e instanceof Thrown || e instanceof JavaError) throw e
      return raise('ParameterResolutionException', `Error converting parameter at index ${i}: Failed to convert String "${v.text}" to type ${showType(p.type)}`)
    }
  }
  const shown = v => (isGiven(v) ? `"${v.text}"` : rt.str(v))
  function titleOf(m, row, i) {
    const own = constant(mark(m, 'ParameterizedTest').args.name)
    const pairs = row.slice(0, m.params.length).map((v, k) => `${m.params[k].name} = ${shown(v)}`).join(', ')
    if (own === undefined) return `[${i + 1}] ${pairs}`
    return own.replace(/\{index\}/g, i + 1).replace(/\{(\d+)\}/g, (all, n) => (row[n] === undefined ? all : shown(row[n]))).replace(/\{argumentsWithNames\}/g, pairs).replace(/\{arguments\}/g, row.map(shown).join(', ')).replace(/\{displayName\}/g, `${m.name}()`)
  }

  // ---- Running ----
  const family = cls => [...rt.chain(cls)].reverse().filter(c => !c.native)
  const those = (cls, label) => family(cls).flatMap(c => c.methods.filter(m => mark(m, label)))
  const allTests = cls => { const seen = new Set(); return rt.chain(cls).flatMap(c => c.methods.filter(m => KINDS.some(k => mark(m, k)) && !seen.has(m.name) && (c === cls || seen.add(m.name)))) }
  const saysOf = e => (['AssertionFailedError', 'AssertionError', 'MultipleFailuresError'].includes(e.obj.cls.name) ? e.obj.message ?? '' : rt.str(e.obj).replace(/^java\.lang\./, ''))

  /**
   * Runs the tests of one class, each on a new object. `bench` is what Spring puts around them:
   * { fill(self), around(cls, method, run) }. `outer` makes the object that a @Nested class belongs to.
   */
  function runClass(cls, { bench = null, outer = null, strict = false } = {}) {
    const results = []
    const home = `${outer ? `${outer.name} ` : ''}${constant(mark(cls, 'DisplayName')?.args.value) ?? called(cls)}`
    const isStrict = strict || rt.chain(cls).some(c => (c.annotations ?? []).some(a => a.name === 'ExtendWith' && listed(a.args.value).some(v => v.name === 'MockitoExtension')))
    const make = () => {
      const around = outer?.make()
      const self = rt.construct(cls, [], cls.line, around ? { self: around.self, cls: outer.cls, outer: null, vars: new Map(), parent: null } : null)
      return { self, all: [...(around?.all ?? []), { self, cls }] }
    }
    const off = mark(cls, 'Disabled')
    const say = (m, title, more) => results.push({ home, name: m.name, title, line: m.line, ...more })
    /** One test, or one case of it. */
    function one(m, title, row) {
      const failed = e => { if (!(e instanceof Thrown)) throw e; return { ok: false, message: saysOf(e), line: e.line, error: e } }
      let end = { ok: true }
      const turn = () => rt.mocks.during(isStrict, () => {
        const { self, all } = make()
        for (const x of all) { if (isStrict) rt.mocks.fill(x.self); bench?.fill(x.self) }
        const values = m.params.map((p, i) => {
          if (row && i < row.length) return converted(row[i], p, i)
          if (p.type.name === 'RepetitionInfo') return new Native('RepetitionInfo', title.at)
          if (p.type.name === 'TestInfo') return new Native('TestInfo', { name: title.text })
          if (isStrict && mark(p, 'Mock')) return rt.mocks.make(rt.classes.get(p.type.name), { name: p.name })
          return raise('ParameterResolutionException', `No ParameterResolver registered for parameter [${showType(p.type)} ${p.name}] in method [void ${called(cls)}.${m.name}(${m.params.map(x => showType(x.type)).join(',')})].`, 'JUnit calls the test, and it doesn’t know what to give for this. With @ParameterizedTest and a source above the method, it does.')
        })
        const ends = []
        const does = (x, y) => { try { rt.invokeMethod(x, y, y.params.map(() => new Native('TestInfo', { name: title.text }))) } catch (e) { if (!(e instanceof Thrown)) throw e; ends.push(e) } }
        const began = []
        for (const x of all) { began.push(x); for (const b of those(x.cls, 'BeforeEach')) if (!ends.length) does(x.self, b) }
        if (!ends.length) try { rt.invokeMethod(self, m, values) } catch (e) { if (!(e instanceof Thrown)) throw e; ends.push(e) }
        for (const x of began.reverse()) for (const a of those(x.cls, 'AfterEach')) does(x.self, a)
        if (ends.length) throw ends[0]
      })
      try { if (bench) bench.around(cls, m, turn); else turn() } catch (e) { end = failed(e) }
      say(m, title.text, { ...end, line: end.line ?? m.line, ...(title.case && { case: title.case }) })
    }

    rt.ready(cls)
    let broken = null
    for (const b of off ? [] : those(cls, 'BeforeAll')) {
      if (!b.mods.has('static')) throw new JavaError(`@BeforeAll method ${b.name}() must be static`, b.line, 'It runs before there is any test object.')
      try { rt.invokeMethod(null, b, []) } catch (e) { if (!(e instanceof Thrown)) throw e; broken ??= e }
    }
    for (const m of allTests(cls)) {
      const own = constant(mark(m, 'DisplayName')?.args.value)
      const plainly = own ?? `${m.name}()`
      if (m.returns.name !== 'void') throw new JavaError(`${m.name} is a test, so it must be void`, m.line)
      if (m.mods.has('private')) throw new JavaError(`JUnit can’t run ${m.name}, because it’s private`, m.line)
      if (m.mods.has('static')) throw new JavaError(`JUnit can’t run ${m.name}, because it’s static`, m.line, 'Each test gets an object of its own, so it belongs to an object.')
      const skip = off ?? mark(m, 'Disabled')
      if (skip) { say(m, plainly, { ok: true, skipped: constant(skip.args.value) ?? 'switched off' }); continue }
      if (broken) { say(m, plainly, { ok: false, message: saysOf(broken), line: broken.line, error: broken }); continue }
      const again = mark(m, 'RepeatedTest')
      if (again) { const all = Number(constant(again.args.value)); for (let i = 1; i <= all; i++) one(m, { text: `repetition ${i} of ${all}`, at: { now: i, all }, case: i }); continue }
      if (mark(m, 'ParameterizedTest')) { let cases; try { cases = casesOf(cls, m) } catch (e) { if (!(e instanceof Thrown)) throw e; say(m, plainly, { ok: false, message: saysOf(e), error: e }); continue } cases.forEach((row, i) => one(m, { text: titleOf(m, row, i), case: i + 1 }, row)); continue }
      one(m, { text: plainly })
    }
    if (!broken) for (const n of cls.nested.filter(c => mark(c, 'Nested') && isTestClass(c))) results.push(...runClass(n, { bench, strict: isStrict, outer: { name: home, cls, make } }))
    if (!off) for (const a of those(cls, 'AfterAll')) rt.invokeMethod(null, a, [])
    return results
  }
  return { runClass }
}
