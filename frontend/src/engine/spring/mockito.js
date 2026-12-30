// Stand-ins the way Mockito makes them: objects that answer what a test told them to, and
// remember what they were asked.
import { JavaError } from '../java/parser.js'
import { called, Chr, ClassRef, Dbl, JArray, JList, JObj, JOptional, Native, showType } from '../java/values.js'

const low = s => s[0].toLowerCase() + s.slice(1)
const has = (x, name) => x?.annotations?.some(a => a.name === name)
export const MOCK_TYPES = ['Mockito', 'ArgumentMatchers', 'ArgumentCaptor', 'MockitoExtension', 'InOrder', 'OngoingStubbing', 'InvocationOnMock', 'MockitoAnnotations', 'Strictness']
/** What a repository has without anybody writing it, and what that gives back. */
const OF_REPOSITORIES = { save: null, saveAll: 'List', saveAndFlush: null, delete: undefined, deleteAll: undefined, deleteById: undefined, deleteAllById: undefined, deleteAllInBatch: undefined, flush: undefined, findById: 'Optional', existsById: 'boolean', getReferenceById: null, findAll: 'List', findAllById: 'List', count: 'long' }
/** What every object can do, and how many values it takes. */
const JOBS = { toString: 0, equals: 1, hashCode: 0 }
const typed = name => ({ name, args: [], dims: 0 })

/** `fileOf` gives the name of the file that a line is in. */
export function installMocks(rt, { fileOf = () => '' } = {}) {
  const { raise } = rt
  let session = null // { strict, mocks } while a test runs
  let calls = 0
  let last = null // the call that when( … ) is about
  let waiting = [] // what any() and eq() have left behind for the next call
  let mode = null // verify(mock): how often, for the next call
  let telling = null // doReturn( … ).when(mock): the answers, for the next call
  let half = null // when( … ) without an answer yet

  // ---- In words ----
  const quoted = v => (typeof v === 'string' ? `"${v}"` : v instanceof Chr ? `'${v.v}'` : v instanceof JArray ? `[${v.items.map(quoted).join(', ')}]` : rt.str(v))
  const suffix = (v, type) => (typeof v === 'number' && /^long$/i.test(type?.name ?? '') ? `${v}L` : v instanceof Dbl && /^double$/i.test(type?.name ?? '') ? `${rt.str(v)}d` : quoted(v))
  const callOf = (mock, decl, parts) => {
    const start = `${mock.about.name}.${decl.name}(`
    const inOne = parts.join(', ')
    return (start + inOne).length > 45 && parts.length ? `${start}\n    ${parts.join(',\n    ')}\n);` : `${start}${inOne});`
  }
  const shown = c => callOf(c.mock, c.decl, c.args.map((a, i) => suffix(a, c.decl.params[i]?.type)))
  const wantedText = (mock, decl, wanted) => callOf(mock, decl, wanted.map((w, i) => (w.exact !== undefined ? suffix(w.exact, decl.params[i]?.type) : w.text)))
  const at = line => `-> at ${rt.placeOf?.(line) ?? `line ${line}`}`
  const many = n => `${n} time${n === 1 ? '' : 's'}`

  // ---- Matchers ----
  const matcher = (text, fits, gives = null, more = {}) => { waiting.push({ text, fits, ...more }); return gives }
  const exactly = v => ({ exact: v, fits: a => rt.equals(v, a) })
  const isText = a => typeof a === 'string'
  const nameOf = type => type.cls ? called(type.cls) : type.name
  const START = { int: 0, long: 0, Integer: 0, Long: 0, short: 0, Short: 0, byte: 0, Byte: 0, double: new Dbl(0), Double: new Dbl(0), boolean: false, Boolean: false, String: '' }
  const matchers = {
    any: (type = null) => (type === null ? matcher('<any>', () => true) : matcher(`<any ${nameOf(type)}>`, a => a !== null && rt.fits(a, typed(nameOf(type))), START[nameOf(type)] ?? null)),
    anyString: () => matcher('<any string>', isText, ''), anyInt: () => matcher('<any integer>', a => typeof a === 'number', 0), anyLong: () => matcher('<any long>', a => typeof a === 'number', 0),
    anyDouble: () => matcher('<any double>', a => a instanceof Dbl, new Dbl(0)), anyBoolean: () => matcher('<any boolean>', a => typeof a === 'boolean', false),
    ...Object.fromEntries(['List', 'Set', 'Map', 'Collection'].map(n => [`any${n}`, () => matcher(`<any ${n}>`, a => a !== null && rt.fits(a, typed(n)), empty(n))])),
    eq: v => matcher(null, a => rt.equals(v, a), v, { exact: v }), same: v => matcher(`same(${quoted(v)})`, a => a === v, v),
    argThat: f => matcher('<custom argument matcher>', a => rt.fn(f)(a) === true), intThat: f => matcher('<custom argument matcher>', a => rt.fn(f)(a) === true, 0), longThat: f => matcher('<custom argument matcher>', a => rt.fn(f)(a) === true, 0),
    isNull: () => matcher('isNull()', a => a === null), isNotNull: () => matcher('notNull()', a => a !== null), notNull: () => matcher('notNull()', a => a !== null),
    startsWith: v => matcher(`startsWith("${v}")`, a => isText(a) && a.startsWith(v), ''), endsWith: v => matcher(`endsWith("${v}")`, a => isText(a) && a.endsWith(v), ''),
    contains: v => matcher(`contains("${v}")`, a => isText(a) && a.includes(v), ''), matches: v => matcher(`matches("${v}")`, a => isText(a) && new RegExp(v).test(a), ''),
  }
  /** What the call was made with: exact values, or matchers for all of them. */
  function wantedFrom(args) {
    const found = waiting
    waiting = []
    if (!found.length) return args.map(exactly)
    if (found.length === args.length) return found
    return misused(`${args.length} matchers expected, ${found.length} recorded:\n${at(rt.line)}`)
  }
  const misused = what => {
    waiting = []
    return raise('InvalidUseOfMatchersException', `\nInvalid use of argument matchers!\n${what}\n\nThis exception may occur if matchers are combined with raw values:\n    //incorrect:\n    someMethod(any(), "raw String");\nWhen using matchers, all arguments have to be provided by matchers.\nFor example:\n    //correct:\n    someMethod(any(), eq("String by matcher"));\n\nFor more info see javadoc for Matchers class.\n`, 'One matcher, and all have to be matchers. Put eq( … ) around the plain values.')
  }
  const fitsAll = (wanted, args) => wanted.length === args.length && wanted.every((w, i) => w.fits(args[i]))

  // ---- Making one ----
  /** What a stand-in says if nobody told it anything: nothing, 0, false, or an empty list. */
  function empty(name) {
    if (name in START) return name === 'String' ? null : START[name]
    if (name === 'char' || name === 'Character') return new Chr('\0')
    if (name === 'Optional') return new JOptional(null)
    if (['List', 'Collection', 'Iterable', 'ArrayList', 'LinkedList'].includes(name)) return new JList([])
    if (['Set', 'HashSet', 'LinkedHashSet', 'TreeSet', 'SortedSet'].includes(name)) return rt.library.construct[name.includes('Set') && name !== 'Set' && name !== 'SortedSet' ? name : name === 'SortedSet' ? 'TreeSet' : 'HashSet']()
    if (['Map', 'HashMap', 'LinkedHashMap', 'TreeMap', 'SortedMap'].includes(name)) return rt.library.construct[name === 'Map' ? 'HashMap' : name === 'SortedMap' ? 'TreeMap' : name]()
    if (name === 'Stream') return rt.invoke(new JList([]), 'stream', [])
    return null
  }
  const nothing = type => (type.name === 'void' ? undefined : type.dims ? null : empty(type.name))
  const isMock = v => v instanceof JObj && Boolean(v.about)
  const isRepository = cls => rt.interfacesOf(cls).some(i => /^(Jpa|Crud|ListCrud|ListPagingAndSorting|PagingAndSorting)?Repository$/.test(i.name))

  /** `from` is the real object behind a spy. */
  function make(cls, { name, from = null } = {}) {
    if (!cls || cls.native) return raise('MockitoException', 'Cannot mock this class', 'This small Mockito stands in for classes and interfaces of your own. For somebody else’s, such as a clock or a list, take a real one: Clock.fixed( … ) or List.of( … ).')
    if (cls.kind === 'enum' || cls.mods.has('sealed')) return raise('MockitoException', `\nCannot mock/spy class ${cls.name}\nMockito cannot mock/spy because :\n - ${cls.kind === 'enum' ? 'an enum' : 'a sealed class'}`)
    const self = typed(cls.name)
    const mock = rt.hollow({
      name: `${cls.name}$MockitoMock`, shown: called(cls), kind: 'class', parent: cls.kind === 'interface' ? null : self, supers: cls.kind === 'interface' ? [self] : [], annotations: [], mods: new Set(), fields: [], constructors: [], constants: [], setup: [], nested: [], methods: [], outer: null,
    })
    const about = { name: name ?? low(called(cls)), given: name, cls, calls: [], stubs: [], from }
    if (from) Object.assign(mock, { f: { ...from.f }, around: from.around, base: from.base })
    const answer = (id, args, decl) => {
      // These three are never told anything, and nobody counts them.
      if (JOBS[id] === args.length) {
        const own = from && (decl ?? rt.findMethods(cls, id).find(m => m.params.length === args.length))
        if (own) return decl ? rt.REAL : bodyOf({ mock, decl: own, args })
        if (from) return id === 'toString' ? rt.plainText(mock) : id === 'hashCode' ? rt.identity(mock) : args[0] === mock
        return id === 'toString' ? about.given ?? `Mock for ${called(cls)}, hashCode: ${rt.identity(mock)}` : id === 'hashCode' ? rt.identity(mock) : args[0] === mock
      }
      return asked(mock, decl ?? { name: id, params: args.map(() => ({ type: typed('Object') })), returns: typed(OF_REPOSITORIES[id] === undefined ? 'void' : OF_REPOSITORIES[id] ?? 'Object'), generics: [], owner: cls, free: true, throws: [] }, args)
    }
    mock.isProxy = true
    mock.about = about
    mock.handler = Object.assign(answer, { names: [], knows: id => ['toString', 'equals', 'hashCode'].includes(id) || (isRepository(cls) && Object.hasOwn(OF_REPOSITORIES, id)) })
    session?.mocks.push(mock)
    return mock
  }
  const same = (a, b) => a === b || (a.free && b.free && a.name === b.name)
  /** Somebody calls a stand-in. That may be the code under test, or when( … ), or verify( … ). */
  function asked(mock, decl, given) {
    const { about } = mock
    const args = given.map((a, i) => (decl.params[i] && !decl.params[i].many && !decl.generics.includes(decl.params[i].type.name) ? rt.coerce(a, decl.params[i].type, rt.line) : a))
    const wanted = wantedFrom(args)
    const call = { mock, decl, args, line: rt.line, n: ++calls, seen: false }
    if (mode?.mock === mock) { const m = mode; mode = null; check(m, mock, decl, wanted); return nothing(decl.returns) }
    if (telling?.mock === mock) { const { answers, lenient } = telling; telling = null; tell(about, { decl, wanted, answers, lenient, line: rt.line }); return nothing(decl.returns) }
    const stub = about.stubs.findLast(s => same(s.decl, decl) && fitsAll(s.wanted, args))
    if (!stub) mismatch(about, call)
    about.calls.push(call)
    last = { mock, call, wanted }
    if (!stub) return about.from ? real(mock, decl, args) : nothing(decl.returns)
    stub.used = true
    call.stubbed = true
    stub.wanted.forEach((w, i) => w.keep?.(args[i]))
    const say = stub.answers[Math.min(stub.at ?? 0, stub.answers.length - 1)]
    stub.at = (stub.at ?? 0) + 1
    const out = say(call)
    return decl.returns.name === 'void' ? undefined : out === undefined || decl.free || decl.generics.includes(decl.returns.name) ? out ?? null : rt.coerce(out, decl.returns, rt.line)
  }
  /** A spy does the real work, unless it was told something else. */
  function real(mock, decl, args) {
    const behind = mock.about.from
    if (behind?.handler) return behind.handler(decl.name, args, decl.free ? null : decl)
    return decl.body ? rt.REAL : raise('MockitoException', `\nCannot call abstract real method on java object!\nCalling real methods is only possible when mocking non abstract method.`)
  }
  function tell(about, stub) {
    for (const a of stub.answers) a.fits?.(stub.decl)
    about.stubs.push(stub)
    session?.stubs.push(Object.assign(stub, { about, file: fileOf(stub.line) }))
  }
  /** The code asks for something else than the test has prepared. Mockito says so at once, if it's strict. */
  function mismatch(about, call) {
    if (!session?.strict || telling || mode) return
    const near = session.stubs.filter(s => s.about === about && same(s.decl, call.decl) && !s.used && !s.lenient && s.file !== fileOf(call.line))
    if (near.length) raise('PotentialStubbingProblem', `\nStrict stubbing argument mismatch. Please check:\n - this invocation of '${call.decl.name}' method:\n    ${shown(call)}\n    ${at(call.line)}\n - has following stubbing(s) with different arguments:\n${near.map((s, i) => `    ${i + 1}. ${wantedText(call.mock, s.decl, s.wanted)}\n      ${at(s.line)}`).join('\n')}\nTypically, stubbing argument mismatch indicates user mistake when writing tests.\nMockito fails early so that you can debug potential problem easily.\nHowever, there are legit scenarios when this exception generates false negative signal:\n  - stubbing the same method multiple times using 'given().will()' or 'when().then()' API\n    Please use 'will().given()' or 'doReturn().when()' API for stubbing.\n  - stubbed method is intentionally invoked with different arguments by code under test\n    Please use default or 'silent' JUnit Rule (equivalent of Strictness.LENIENT).\nFor more information see javadoc for PotentialStubbingProblem class.`, 'The test prepared an answer for other values than the code asks with.')
  }

  // ---- Telling it what to answer ----
  const giving = v => Object.assign(() => v, { fits(decl) { if (decl.returns.name === 'void') raise('CannotStubVoidMethodWithReturnValue', `\n'${decl.name}' is a *void method* and it *cannot* be stubbed with a *return value*!\nVoids are usually stubbed with Throwables:\n    doThrow(exception).when(mock).someVoidMethod();`); if (decl.free || decl.generics.includes(decl.returns.name)) return; if (v === null ? /^[a-z]/.test(decl.returns.name) && !decl.returns.dims : !rt.fits(v, decl.returns)) raise('WrongTypeOfReturnValue', `\n${v === null ? '\'null\'' : kindName(v)} cannot be returned by ${decl.name}()\n${decl.name}() should return ${showType(decl.returns)}\n***\nIf you're unsure why you're getting above error read on.\nDue to the nature of the syntax above problem might occur because:\n1. This exception *might* occur in wrongly written multi-threaded tests.\n   Please refer to Mockito FAQ on limitations of concurrency testing.\n2. A spy is stubbed using when(spy.foo()).then() syntax. It is safer to stub spies - \n   - with doReturn|Throw() family of methods. More in javadocs for Mockito.spy() method.\n`) } })
  const kindName = v => (typeof v === 'string' ? 'String' : typeof v === 'number' ? 'Integer' : typeof v === 'boolean' ? 'Boolean' : v instanceof Dbl ? 'Double' : v instanceof JObj ? called(v.cls) : v.type ?? v.constructor.name.replace(/^J/, ''))
  const isChecked = cls => !rt.isA(cls, 'RuntimeException') && !rt.isA(cls, 'Error')
  const throwing = what => Object.assign(() => { const obj = what instanceof ClassRef ? (what.cls ? rt.construct(what.cls, []) : rt.makeException(what.name)) : what; rt.throwObject(obj) }, {
    fits(decl) { const cls = what === null ? raise('MockitoException', '\nCannot stub with null throwable!') : what instanceof ClassRef ? what.cls ?? rt.classes.get(what.name) : what.cls; if (isChecked(cls) && !(decl.throws ?? []).some(t => rt.isA(cls, t.name))) raise('MockitoException', `\nChecked exception is invalid for this method!\nInvalid: ${rt.str(what instanceof ClassRef ? rt.makeException(cls.name) : what)}`, `${decl.name}() doesn’t say that it throws ${called(cls)}, so nobody would expect it.`) },
  })
  /** Runs what the method says, as if there was no stand-in. */
  function bodyOf({ mock, decl, args }) {
    const { handler } = mock
    mock.handler = () => { mock.handler = handler; return rt.REAL }
    try { return rt.invokeMethod(mock, decl, args) } finally { mock.handler = handler }
  }
  const working = f => call => rt.fn(f)(new Native('InvocationOnMock', { call }))
  const realWork = call => { const out = real(call.mock, call.decl, call.args); return out === rt.REAL ? bodyOf(call) : out }
  const stubbing = answers => {
    const add = f => (s, ...a) => { const more = a.map(f); if (!s.stub) { s.stub = { ...s.about, answers: [] } } for (const m of more) m.fits?.(s.stub.decl); s.stub.answers.push(...more); if (!s.told) { s.told = true; half = null; tell(s.mock.about, s.stub) } return s }
    return { thenReturn: (s, v = null, ...rest) => add(giving)(s, v, ...rest), thenThrow: add(throwing), thenAnswer: add(working), then: add(working), thenCallRealMethod: s => add(() => realWork)(s, 0), getMock: s => s.mock, ...answers }
  }
  rt.extraMethods.OngoingStubbing = stubbing({})
  function when(lenient = false) {
    settled()
    if (waiting.length) misused(`Misplaced or misused argument matcher detected here:\n\n${at(rt.line)}`)
    const l = last
    last = null
    if (!l) return raise('MissingMethodInvocationException', '\nwhen() requires an argument which has to be \'a method call on a mock\'.\nFor example:\n    when(mock.getArticles()).thenReturn(articles);\n\nAlso, this error might show up because:\n1. you stub either of: final/private/native/equals()/hashCode() methods.\n   Those methods *cannot* be stubbed/verified.\n   Mocking methods declared on non-public parent classes is not supported.\n2. inside when() you don\'t call method on mock but on some other object.\n')
    l.mock.about.calls = l.mock.about.calls.filter(c => c !== l.call) // That was no real question.
    half = { line: rt.line }
    return new Native('OngoingStubbing', { mock: l.mock, about: { decl: l.call.decl, wanted: l.wanted, line: rt.line, lenient } })
  }
  const stubber = (answers, lenient = false) => new Native('Stubber', { answers, lenient })
  const also = f => (s, ...a) => { s.answers.push(...a.map(f)); return s }
  rt.extraMethods.Stubber = {
    doReturn: also(giving), doThrow: also(throwing), doAnswer: also(working), doNothing: s => { s.answers.push(() => undefined); return s },
    when: (s, mock) => { if (!isMock(mock)) notAMock('when', mock); telling = { mock, answers: s.answers, lenient: s.lenient }; return mock },
  }
  const starts = lenient => ({ doReturn: (v, ...a) => stubber([v, ...a].map(giving), lenient), doThrow: (...a) => stubber(a.map(throwing), lenient), doAnswer: f => stubber([working(f)], lenient), doNothing: () => stubber([() => undefined], lenient), doCallRealMethod: () => stubber([realWork], lenient) })
  rt.extraMethods.LenientStubber = { when: () => when(true), ...Object.fromEntries(Object.entries(starts(true)).map(([k, f]) => [k, (_, ...a) => f(...a)])) }
  rt.extraMethods.InvocationOnMock = {
    getArgument: (i, n, type) => { const a = i.call.args; if (n >= a.length) raise('MockitoException', `\nInvalid argument index for the current invocation of method : \n -> at ${i.call.decl.name}\nLast parameter index was ${a.length - 1}`); return type && a[n] !== null && !rt.fits(a[n], typed(nameOf(type))) ? raise('ClassCastException', `Cannot cast to ${nameOf(type)}`) : a[n] },
    getArguments: i => new JArray([...i.call.args]), getMock: i => i.call.mock, callRealMethod: i => realWork(i.call),
  }

  // ---- Asking what it was asked ----
  const times = n => ({ n, text: n, wrong: k => k !== n })
  const how = m => new Native('VerificationMode', m)
  function notAMock(who, v) {
    if (v === null) return raise('NullInsteadOfMockException', `\nArgument passed to ${who}() should be a mock but is null!\nExamples of correct verifications:\n    verify(mock).someMethod();\n    verify(mock, times(10)).someMethod();\n    verify(mock, atLeastOnce()).someMethod();\n    not: verify(mock.someMethod());\nAlso, if you use @Mock annotation don't miss openMocks()`)
    return raise('NotAMockException', `\nArgument passed to ${who}() is of type ${kindName(v)} and is not a mock!\nMake sure you place the parenthesis correctly!\nSee the examples of correct verifications:\n    verify(mock).someMethod();\n    verify(mock, times(10)).someMethod();\n    verify(mock, atLeastOnce()).someMethod();`)
  }
  function check(m, mock, decl, wanted) {
    const { calls: all } = mock.about
    const like = all.filter(c => same(c.decl, decl))
    const hits = like.filter(c => fitsAll(wanted, c.args) && (!m.order || c.n > m.order.at))
    const want = wantedText(mock, decl, wanted)
    const here = at(rt.line)
    const { least, most, n } = m.how
    const keep = () => { hits.forEach(c => { c.seen = true; wanted.forEach((w, i) => w.keep?.(c.args[i])) }) }
    if (m.how.only && (hits.length !== 1 || all.length !== 1)) {
      if (hits.length) return raise('NoInteractionsWanted', `\nNo interactions wanted here:\n${here}\nBut found this interaction on mock '${mock.about.name}':\n${at(all.find(c => !hits.includes(c))?.line)}`)
    }
    if (most !== undefined) return hits.length > most ? raise('MoreThanAllowedActualInvocations', `\nWanted at most ${many(most)} but was ${hits.length}`) : keep()
    const need = least ?? n
    if (m.order) {
      if (hits.length < need || (n !== undefined && n === 0 && hits.length)) return raise('VerificationInOrderFailure', `\nVerification in order failure\nWanted but not invoked:\n${want}\n${here}${m.order.last ? `\nWanted anywhere AFTER following interaction:\n${shown(m.order.last)}\n${at(m.order.last.line)}\n` : ''}`)
      const taken = n === undefined ? hits : hits.slice(0, n)
      taken.forEach(c => { c.seen = true; wanted.forEach((w, i) => w.keep?.(c.args[i])) })
      if (taken.length) Object.assign(m.order, { at: taken.at(-1).n, last: taken.at(-1) })
      return undefined
    }
    if (n === 0 && hits.length) return raise('NeverWantedButInvoked', `\n${want}\nNever wanted here:\n${here}\nBut invoked here:\n${hits.map(c => `${at(c.line)} with arguments: [${c.args.map(a => rt.str(a)).join(', ')}]`).join('\n')}\n`)
    if (!hits.length && need > 0) {
      // Something like it was called, only with other values.
      if (like.length) {
        const off = c => c.args.map((a, i) => (wanted[i]?.fits(a) ? null : i)).filter(i => i !== null)
        return raise('ArgumentsAreDifferent', `\nArgument(s) are different! Wanted:\n${want}\n${here}\nActual invocations have different arguments${like.length === 1 && like[0].args.length > 1 ? ` at position [${off(like[0]).join(', ')}]` : ''}:\n${like.map(c => `${shown(c)}\n${at(c.line)}`).join('\n')}\n`)
      }
      const rest = all.length ? `\nHowever, there ${all.length === 1 ? 'was exactly 1 interaction' : `were exactly ${all.length} interactions`} with this mock:\n${all.map(c => `${shown(c)}\n${at(c.line)}\n`).join('\n')}\n` : 'Actually, there were zero interactions with this mock.\n'
      return raise('WantedButNotInvoked', `\nWanted but not invoked:\n${want}\n${here}\n${rest}`)
    }
    if (least !== undefined && hits.length < least) return raise('TooFewActualInvocations', `\n${want}\nWanted *at least* ${many(least)}:\n${here}\nBut was ${many(hits.length)}:\n${hits.map(c => at(c.line)).join('\n')}\n`)
    if (n !== undefined && hits.length < n) return raise('TooFewActualInvocations', `\n${want}\nWanted ${many(n)}:\n${here}\nBut was ${many(hits.length)}:\n${hits.map(c => at(c.line)).join('\n')}\n`)
    if (n !== undefined && hits.length > n) return raise('TooManyActualInvocations', `\n${want}\nWanted ${many(n)}:\n${here}\nBut was ${many(hits.length)}:\n${hits.map(c => at(c.line)).join('\n')}\n\n`)
    return keep()
  }
  function verify(mock, m = times(1), order = null) {
    settled()
    if (!isMock(mock)) return notAMock('verify', mock)
    mode = { mock, how: m, order, line: rt.line }
    return mock
  }
  /** Something was begun and never finished, such as verify(mailer) without a method behind it. */
  function settled() {
    const [m, h] = [mode, half]
    mode = half = null
    if (m) raise('UnfinishedVerificationException', `\nMissing method call for verify(mock) here:\n${at(m.line)}\n\nExample of correct verification:\n    verify(mock).doSomething()\n\nAlso, this error might show up because you verify either of: final/private/equals()/hashCode() methods.\nThose methods *cannot* be stubbed/verified.\nMocking methods declared on non-public parent classes is not supported.\n`)
    if (h) raise('UnfinishedStubbingException', `\nUnfinished stubbing detected here:\n${at(h.line)}\n\nE.g. thenReturn() may be missing.\nExamples of correct stubbing:\n    when(mock.isOk()).thenReturn(true);\n    when(mock.isOk()).thenThrow(exception);\n    doThrow(exception).when(mock).someVoidMethod();\nHints:\n 1. missing thenReturn()\n 2. you are trying to stub a final method, which is not supported\n 3. you are stubbing the behaviour of another mock inside before 'thenReturn' instruction is completed\n`)
  }
  const ofThose = mocks => mocks.forEach(m => { if (!isMock(m)) notAMock('verifyNoMoreInteractions(mock)', m) })
  rt.extraMethods.InOrder = { verify: (o, mock, m) => verify(mock, m, o), verifyNoMoreInteractions: o => { const more = o.mocks.flatMap(m => m.about.calls).find(c => c.n > o.at && !c.seen); if (more) raise('VerificationInOrderFailure', `\nNo interactions wanted here:\n${at(rt.line)}\nBut found this interaction on mock '${more.mock.about.name}':\n${at(more.line)}`) } }

  // ---- ArgumentCaptor: a matcher that keeps what it sees ----
  const captor = type => new Native('ArgumentCaptor', { of: type ? nameOf(type) : 'Object', kept: [] })
  rt.extraStatics.ArgumentCaptor = { forClass: captor, captor: () => captor() }
  rt.extraMethods.ArgumentCaptor = {
    capture: c => matcher(`<Capturing argument: ${c.of}>`, () => true, START[c.of] ?? null, { keep: v => { c.kept.push(v) } }),
    getValue: c => (c.kept.length ? c.kept.at(-1) : raise('MockitoException', '\nNo argument value was captured!\nYou might have forgotten to use argument.capture() in verify()...\n...or you used capture() in stubbing but stubbed method was not called.\nBe aware that it is recommended to use capture() only with verify()\n\nExamples of correct argument capturing:\n    ArgumentCaptor<Person> argument = ArgumentCaptor.forClass(Person.class);\n    verify(mock).doSomething(argument.capture());\n    assertEquals("John", argument.getValue().getName());\n')),
    getAllValues: c => new JList([...c.kept]),
  }

  const forget = mocks => mocks.forEach(m => { if (!isMock(m)) notAMock('reset', m); m.about.calls = [] })
  const start = {
    ...matchers,
    mock(type, name) {
      if (!(type instanceof ClassRef)) throw new JavaError('mock() needs a class here', rt.line, 'Write mock(Mailer.class).')
      return make(type.cls ?? rt.classes.get(type.name), { name: typeof name === 'string' ? name : undefined })
    },
    spy(v) {
      if (v instanceof ClassRef) return make(v.cls, { from: rt.construct(v.cls, []) })
      if (!(v instanceof JObj)) return v === null ? raise('NullPointerException') : make(null)
      return make(v.cls, { from: v })
    },
    when: () => when(), lenient: () => new Native('LenientStubber'), ...starts(false),
    verify: (mock, m) => verify(mock, m), times: n => (n < 0 ? raise('MockitoException', 'Negative value is not allowed here') : how(times(n))), never: () => how(times(0)), only: () => how({ ...times(1), only: true }),
    atLeast: n => how({ least: n }), atLeastOnce: () => how({ least: 1 }), atMost: n => how({ most: n }), atMostOnce: () => how({ most: 1 }),
    verifyNoInteractions(...mocks) {
      settled(); ofThose(mocks)
      for (const { about } of mocks) if (about.calls.length) raise('NoInteractionsWanted', `\nNo interactions wanted here:\n${at(rt.line)}\nBut found these interactions on mock '${about.name}':\n${about.calls.map(c => at(c.line)).join('\n')}\n${about.calls.length === 1 ? 'Actually, above is the only interaction with this mock.' : ''}`)
    },
    verifyNoMoreInteractions(...mocks) {
      settled(); ofThose(mocks)
      for (const { about } of mocks) {
        const more = about.calls.find(c => !c.seen && !(session?.strict && c.stubbed))
        if (!more) continue
        const all = about.calls.length === 1 ? 'Actually, above is the only interaction with this mock.' : `***\nFor your reference, here is the list of all invocations ([?] - means unverified).\n${about.calls.map((c, i) => `${i + 1}. ${c.seen ? '' : '[?]'}${at(c.line)}`).join('\n')}\n`
        raise('NoInteractionsWanted', `\nNo interactions wanted here:\n${at(rt.line)}\nBut found this interaction on mock '${about.name}':\n${at(more.line)}\n${all}`)
      }
    },
    inOrder: (...mocks) => { ofThose(mocks); return new Native('InOrder', { mocks, at: 0, last: null }) },
    reset: (...mocks) => { forget(mocks); mocks.forEach(m => { m.about.stubs = [] }) }, clearInvocations: (...mocks) => forget(mocks),
  }
  Object.assign(rt.extraCalls, start)
  rt.extraStatics.Mockito = start
  rt.extraStatics.ArgumentMatchers = matchers

  // ---- @Mock, @Spy, @Captor and @InjectMocks ----
  function fill(self) {
    const fields = [...rt.chain(self.cls)].reverse().flatMap(c => c.fields)
    const made = []
    for (const f of fields) {
      const cls = rt.classes.get(f.type.name)
      if (has(f, 'Mock')) self.f[f.name] = make(cls, { name: f.name })
      else if (has(f, 'Spy')) self.f[f.name] = make(cls, { name: f.name, from: self.f[f.name] ?? rt.construct(cls, []) })
      else if (has(f, 'Captor')) self.f[f.name] = captor(f.type.args[0] ? { name: f.type.args[0].name } : null)
      else continue
      if (!has(f, 'Captor')) made.push([f, self.f[f.name]])
    }
    /** The stand-in that goes there: by its type, and by its name if several have it. */
    const pick = p => { const fits = made.filter(([, v]) => rt.fits(v, p.type)); return (fits.find(([f]) => f.name === p.name) ?? fits[0])?.[1] ?? null }
    for (const f of fields.filter(x => has(x, 'InjectMocks'))) {
      const cls = rt.classes.get(f.type.name)
      const biggest = cls.constructors.reduce((a, b) => (!a || b.params.length > a.params.length ? b : a), null)
      if (self.f[f.name] === null && biggest?.params.length) { self.f[f.name] = rt.construct(cls, biggest.params.map(p => pick(p) ?? nothing(p.type)), biggest.line); continue }
      const obj = (self.f[f.name] ??= rt.construct(cls, []))
      for (const x of rt.chain(cls).flatMap(c => c.fields)) if (!x.mods.has('static') && !x.mods.has('final') && obj.f[x.name] === null) obj.f[x.name] = pick(x)
    }
  }
  rt.extraStatics.MockitoAnnotations = { openMocks: self => { fill(self); return new Native('AutoCloseable') } }
  rt.extraMethods.AutoCloseable = { close: () => {} }

  return {
    make, fill, isMock,
    /** Runs one test. A strict one complains about answers that nobody asked for. */
    during(strict, work) {
      const around = session
      session = { strict, mocks: [], stubs: [] }
      last = mode = telling = half = null
      waiting = []
      try {
        const out = work()
        if (!strict) return out
        settled()
        const idle = session.stubs.filter(s => !s.used && !s.lenient)
        if (idle.length) raise('UnnecessaryStubbingException', `\nUnnecessary stubbings detected.\nClean & maintainable test code requires zero unnecessary code.\nFollowing stubbings are unnecessary (click to navigate to relevant line of code):\n${idle.map((s, i) => `  ${i + 1}. ${at(s.line)}`).join('\n')}\nPlease remove unnecessary stubbings or use 'lenient' strictness. More info: javadoc for UnnecessaryStubbingException class.`, 'The test prepares an answer that the code never asks for. Take that line out, or find out why nobody asks.')
        return out
      } finally { session = around; last = mode = telling = half = null; waiting = [] }
    },
    /** What the test told these is forgotten, for the next one. */
    clear: mocks => mocks.forEach(m => { m.about.calls = []; m.about.stubs = [] }),
  }
}
