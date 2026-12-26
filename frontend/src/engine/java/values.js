// How Java values are held in JavaScript. int and long are numbers, text is a
// string, true and false are booleans; everything else is one of these classes.

/** A double. Kept apart from int so that 7 / 2 is 3 and 4.0 still prints as 4.0. */
export class Dbl { constructor(v) { this.v = v } }
export class Chr { constructor(v) { this.v = v } }
export class JList { constructor(items = [], fixed = false) { this.items = items; this.fixed = fixed } }
export class JArray { constructor(items) { this.items = items } }
export class JStream { constructor(items, kind = null) { this.items = items; this.kind = kind } }
export class JOptional { constructor(value = null) { this.value = value } }
export class JEntry { constructor(key, value) { this.key = key; this.value = value } }
/** Maps and sets find things by Java equality, so they file values under a text key. */
export class JMap { constructor(sorted = false, fixed = false) { this.data = new Map(); this.sorted = sorted; this.fixed = fixed } }
export class JSet { constructor(sorted = false, fixed = false) { this.data = new Map(); this.sorted = sorted; this.fixed = fixed } }
/** Objects provided by a library: a counter, a logger, a ResponseEntity. */
export class Native { constructor(type, state = {}) { this.type = type; Object.assign(this, state) } }
/** An object of a class the learner wrote, or an exception. */
export class JObj { constructor(cls) { this.cls = cls; this.f = Object.create(null) } }
/** A class used as a value, for calls like Math.max or Status.OPEN. */
export class ClassRef { constructor(name, cls = null) { this.name = name; this.cls = cls } }

/** A Java exception on its way up the call stack. */
export class Thrown extends Error {
  constructor(obj, line) {
    super(obj.message ?? obj.cls.name)
    this.obj = obj
    this.line = line
  }
}

export const isNumber = v => typeof v === 'number' || v instanceof Dbl || v instanceof Chr
export const num = v => (v instanceof Dbl ? v.v : v instanceof Chr ? v.v.charCodeAt(0) : v)

export function typeName(v) {
  if (v === null || v === undefined) return 'null'
  if (typeof v === 'string') return 'String'
  if (typeof v === 'number') return 'int'
  if (typeof v === 'boolean') return 'boolean'
  if (typeof v === 'function') return 'a lambda'
  if (v instanceof JObj) return v.cls.name
  if (v instanceof Native) return v.type
  return { Dbl: 'double', Chr: 'char', JList: 'List', JArray: 'array', JStream: 'Stream', JOptional: 'Optional', JMap: 'Map', JSet: 'Set', JEntry: 'Map.Entry', ClassRef: 'class' }[v.constructor.name] ?? 'Object'
}

export const showType = t => t.name + (t.args?.length ? `<${t.args.map(showType).join(', ')}>` : '') + '[]'.repeat(t.dims ?? 0)

// Exceptions that exist without being declared, and what each one extends.
export const EXCEPTIONS = {
  Throwable: null, Error: 'Throwable', Exception: 'Throwable', RuntimeException: 'Exception', StackOverflowError: 'Error',
  IllegalArgumentException: 'RuntimeException', IllegalStateException: 'RuntimeException', NullPointerException: 'RuntimeException',
  UnsupportedOperationException: 'RuntimeException', ArithmeticException: 'RuntimeException', ClassCastException: 'RuntimeException',
  IndexOutOfBoundsException: 'RuntimeException', NoSuchElementException: 'RuntimeException', NumberFormatException: 'IllegalArgumentException',
  IOException: 'Exception', InterruptedException: 'Exception',
  ResponseStatusException: 'RuntimeException', DataAccessException: 'RuntimeException', DataIntegrityViolationException: 'DataAccessException',
  MethodArgumentNotValidException: 'Exception', HttpMessageNotReadableException: 'RuntimeException',
  MethodArgumentTypeMismatchException: 'RuntimeException', MissingServletRequestParameterException: 'Exception',
  InvalidDataAccessApiUsageException: 'DataAccessException', EmptyResultDataAccessException: 'DataAccessException', IncorrectResultSizeDataAccessException: 'DataAccessException',
  OptimisticLockingFailureException: 'DataAccessException', ObjectOptimisticLockingFailureException: 'OptimisticLockingFailureException',
  DateTimeException: 'RuntimeException', DateTimeParseException: 'DateTimeException',
  AuthenticationException: 'RuntimeException', UsernameNotFoundException: 'AuthenticationException', AccessDeniedException: 'RuntimeException',
  AssertionError: 'Error', AssertionFailedError: 'AssertionError',
}

/** The closest known word to a misspelt one, for "did you mean". */
export function closest(word, words) {
  const distance = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i)
    for (let i = 1; i <= a.length; i++) {
      const next = [i]
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      row = next
    }
    return row[b.length]
  }
  const low = word.toLowerCase()
  const best = [...words].map(w => [distance(low, w.toLowerCase()), w]).sort((a, b) => a[0] - b[0])[0]
  return best && best[0] <= Math.max(1, Math.floor(word.length / 4)) && best[1] !== word ? best[1] : null
}
export const didYouMean = (word, words) => { const w = closest(word, words); return w ? `Did you mean ${w}?` : null }
