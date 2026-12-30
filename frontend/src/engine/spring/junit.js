// Runs JUnit tests written by the learner: @Test methods and the common assertions.
import { JavaError } from '../java/parser.js'
import { Thrown } from '../java/values.js'

const has = (x, name) => x.annotations.some(a => a.name === name)
export const ASSERTIONS = ['assertEquals', 'assertNotEquals', 'assertTrue', 'assertFalse', 'assertNull', 'assertNotNull', 'assertThrows', 'fail']

export function installJunit(rt) {
  const quote = v => (v === null ? 'null' : `<${rt.str(v)}>`)
  const wrong = (message, text) => rt.raise('AssertionFailedError', message ? `${message} ==> ${text}` : text)
  rt.extraCalls = {
    assertEquals: (want, got, message) => { if (!(rt.equals(want, got) || (typeof want === 'number' && typeof got === 'number' && want === got))) wrong(message, `expected: ${quote(want)} but was: ${quote(got)}`) },
    assertNotEquals: (a, b, message) => { if (rt.equals(a, b)) wrong(message, `expected: not equal but was: ${quote(b)}`) },
    assertTrue: (v, message) => { if (v !== true) wrong(message, 'expected: <true> but was: <false>') },
    assertFalse: (v, message) => { if (v !== false) wrong(message, 'expected: <false> but was: <true>') },
    assertNull: (v, message) => { if (v !== null) wrong(message, `expected: <null> but was: ${quote(v)}`) },
    assertNotNull: (v, message) => { if (v === null) wrong(message, 'expected: not <null>') },
    assertThrows: (type, run) => {
      try { rt.fn(run)() } catch (e) {
        if (!(e instanceof Thrown)) throw e
        if (rt.isA(e.obj.cls, type.name)) return e.obj
        return wrong(null, `Unexpected exception type thrown, expected: <${type.name}> but was: <${e.obj.cls.name}>`)
      }
      return wrong(null, `Expected ${type.name} to be thrown, but nothing was thrown.`)
    },
    fail: message => wrong(null, message ?? 'fail'),
  }

  /** Runs every test, each on a new object, and says how it went. */
  return function runTests() {
    const results = []
    for (const cls of rt.classes.values()) {
      if (cls.native || cls.kind !== 'class') continue
      const tests = cls.methods.filter(m => has(m, 'Test'))
      if (!tests.length) continue
      for (const m of tests) {
        if (m.returns.name !== 'void') throw new JavaError(`${m.name} is a test, so it must be void`, m.line)
        if (m.mods.has('private')) throw new JavaError(`JUnit can’t run ${m.name}, because it’s private`, m.line)
        try {
          const self = rt.construct(cls, [], cls.line)
          cls.methods.filter(b => has(b, 'BeforeEach')).forEach(b => rt.invokeMethod(self, b, []))
          rt.invokeMethod(self, m, [])
          results.push({ name: m.name, ok: true })
        } catch (e) {
          if (!(e instanceof Thrown)) throw e
          results.push({ name: m.name, ok: false, message: e.obj.cls.name === 'AssertionFailedError' ? e.obj.message : rt.str(e.obj).replace('java.lang.', ''), line: e.line, error: e })
        }
      }
    }
    return results
  }
}
