// What only test classes may use, and which types it gives back. Names such as get() and user() are
// too short to be known everywhere: in all other code they are most likely a typing mistake.
import { type } from '../java/types.js'
import { ASSERTIONS, MOCK_CALLS, MVC_CALLS, THAT_CALLS } from './calls.js'
import { isTestClass, JUNIT_ANNOTATIONS, JUNIT_TYPES } from './junit.js'
import { MOCK_TYPES } from './mockito.js'
import { MVC_TYPES } from './mockmvc.js'
import { SLICE_ANNOTATIONS, SLICE_TYPES } from './slices.js'

export const TEST_ANNOTATIONS = [...JUNIT_ANNOTATIONS, ...SLICE_ANNOTATIONS, 'Mock', 'Spy', 'Captor', 'InjectMocks']
export const TEST_TYPES = [...JUNIT_TYPES, ...MOCK_TYPES, ...MVC_TYPES, ...SLICE_TYPES]
const CALLS = new Set([...ASSERTIONS, 'arguments', ...MOCK_CALLS, ...MVC_CALLS, ...THAT_CALLS])

const BOXED = { int: 'Integer', long: 'Long', double: 'Double', float: 'Float', boolean: 'Boolean', char: 'Character', byte: 'Byte', short: 'Short' }
const boxed = t => (t && !t.dims && t.name in BOXED ? type(BOXED[t.name]) : t)
/** X for X.class. */
const named = t => (t?.name === 'Class' && t.args[0]?.name !== '?' ? t.args[0] ?? null : null)
const loose = t => (t ? { ...t, fixed: false, isClass: false } : null)

/** What a call gives back. `on` is the type it's called on, or null for one that's imported. undefined: that isn't known here. */
function gives(on, name, given, n, fail) {
  const [first] = given
  if (on === null || on === 'Mockito' || on === 'ArgumentMatchers' || on === 'Assertions') {
    switch (name) {
      case 'mock': return named(first)
      case 'spy': return named(first) ?? loose(first)
      case 'verify': case 'eq': case 'same': return loose(first)
      case 'any': return named(first)
      case 'assertThrows': case 'assertThrowsExactly': case 'assertInstanceOf': return named(first)
      case 'when':
        if (first?.name === 'void') fail('A void method gives back nothing, so when( … ) has nothing to work with', n.line, 'Say first what should happen, and then when: doThrow(new …Exception()).when(stand-in).method( … ).')
        return first && first.name !== 'null' ? type('OngoingStubbing', [boxed(loose(first))]) : null
      case 'anyString': case 'startsWith': case 'endsWith': case 'contains': case 'matches': return type('String')
      case 'anyInt': case 'intThat': return type('int')
      case 'anyLong': case 'longThat': return type('long')
      case 'anyDouble': return type('double')
      case 'anyBoolean': return type('boolean')
      case 'doReturn': case 'doThrow': case 'doAnswer': case 'doNothing': case 'doCallRealMethod': return type('Stubber')
      case 'inOrder': return type('InOrder')
      default: return undefined
    }
  }
  if (on === 'ArgumentCaptor' && name === 'forClass') return named(first) ? type('ArgumentCaptor', [named(first)]) : null
  if ((on === 'Stubber' && name === 'when') || (on === 'InOrder' && name === 'verify')) return loose(first)
  return undefined
}
/** Is this code part of a test class? A helper class next to the tests is, if it's called one. */
const isTest = cls => isTestClass(cls) || /Tests?$/.test(cls.name) || cls.methods.some(m => m.annotations.some(a => ['BeforeEach', 'AfterEach', 'BeforeAll'].includes(a.name)))

export const IN_TESTS = { calls: CALLS, gives, isTest }
