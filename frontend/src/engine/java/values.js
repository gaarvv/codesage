// How Java values are held in JavaScript. int and long are numbers, text is a
// string, true and false are booleans; everything else is one of these classes.

/** A double. Kept apart from int so that 7 / 2 is 3 and 4.0 still prints as 4.0. */
export class Dbl { constructor(v) { this.v = v } }
export class Chr { constructor(v) { this.v = v } }
/** `type` is the Java class it was made from. `mod` counts changes, so that a loop notices them. */
export class JList { constructor(items = [], fixed = false, type = 'List') { this.items = items; this.fixed = fixed; this.type = type; this.mod = 0 } }
export class JArray { constructor(items) { this.items = items } }
/** `items` may be endless, as streams take one at a time. `kind` is int, long or double for streams of plain numbers. */
export class JStream { constructor(items, kind = null) { this.items = items; this.kind = kind } }
export class JOptional { constructor(value = null, kind = null) { this.value = value; this.kind = kind } }
export class JEntry { constructor(key, value) { this.key = key; this.value = value } }
/**
 * Maps find things by Java equality, so they file entries under a text key. `order` is
 * linked (as they were added), hash (as a real HashMap would show them) or sorted, then `by` can hold a comparator.
 */
/** Maps that several threads may use at the same time. */
export const SHARED = new Set(['ConcurrentHashMap', 'ConcurrentSkipListMap'])

export class JMap {
  constructor(order = 'linked', type = 'Map', fixed = false) { this.data = new Map(); this.order = order; this.type = type; this.fixed = fixed; this.mod = 0; this.room = 16; this.by = null }
}
/** A set is a map without values, as in Java. That way keySet() can show the keys of a map that's still in use. */
export class JSet {
  constructor(map = new JMap(), type = 'Set', view = false) { this.map = map; this.type = type; this.view = view }
  get fixed() { return this.map.fixed }
}
/** What values() and entrySet() give back: the same map, seen from another side. */
export class JView { constructor(map, part) { this.map = map; this.part = part; this.type = part === 'entries' ? 'Set' : 'Collection' } }
/** Objects provided by a library: a counter, a logger, a ResponseEntity. */
export class Native { constructor(type, state = {}) { this.type = type; Object.assign(this, state) } }
/** An object of a class the learner wrote, or an exception. */
export class JObj { constructor(cls) { this.cls = cls; this.f = Object.create(null) } }
/** A class used as a value, for calls like Math.max or Status.OPEN. */
export class ClassRef { constructor(name, cls = null, array = 0) { this.name = name; this.cls = cls; this.array = array } }

const MOST_FRAMES = 60
/** A Java exception on its way up the call stack. The object remembers in `frames` where it was thrown first, and from where each method was called. */
export class Thrown extends Error {
  constructor(obj, line) {
    super(obj.message ?? obj.cls.name)
    this.obj = obj
    this.line = line
    obj.frames ??= [line]
  }
  /** It leaves a method that was called in this line. */
  passes(line) { if (this.obj.frames.length < MOST_FRAMES) this.obj.frames.push(line) }
}

export const isNumber = v => typeof v === 'number' || v instanceof Dbl || v instanceof Chr
export const num = v => (v instanceof Dbl ? v.v : v instanceof Chr ? v.v.charCodeAt(0) : v)

/** Long.MAX_VALUE. A JavaScript number can't hold it, so 2^63, which no long can be, stands for it. */
export const LONG_MAX = 2 ** 63
/** A whole number with all of its digits. */
export const exact = v => (v === LONG_MAX ? 2n ** 63n - 1n : BigInt(v))

export function typeName(v) {
  if (v === null || v === undefined) return 'null'
  if (typeof v === 'string') return 'String'
  if (typeof v === 'number') return 'int'
  if (typeof v === 'boolean') return 'boolean'
  if (typeof v === 'function') return 'a lambda'
  if (v instanceof JObj) return called(v.cls)
  if (v.type) return v.type
  return { Dbl: 'double', Chr: 'char', JArray: 'array', JStream: 'Stream', JOptional: 'Optional', JEntry: 'Map.Entry', ClassRef: 'class' }[v.constructor.name] ?? 'Object'
}
/** The name the learner gave a class. Two classes may each have a Node inside, and then one of them has another name in here. */
export const called = cls => cls.shown ?? cls.name

export const showType = t => t.name + (t.args?.length ? `<${t.args.map(showType).join(', ')}>` : '') + '[]'.repeat(t.dims ?? 0)

// Exceptions that exist without being declared, and what each one extends.
export const EXCEPTIONS = {
  Throwable: null, Error: 'Throwable', Exception: 'Throwable', RuntimeException: 'Exception', StackOverflowError: 'Error',
  IllegalArgumentException: 'RuntimeException', IllegalStateException: 'RuntimeException', NullPointerException: 'RuntimeException',
  UnsupportedOperationException: 'RuntimeException', ArithmeticException: 'RuntimeException', ClassCastException: 'RuntimeException',
  IndexOutOfBoundsException: 'RuntimeException', NoSuchElementException: 'RuntimeException', NumberFormatException: 'IllegalArgumentException',
  ConcurrentModificationException: 'RuntimeException', IllegalMonitorStateException: 'RuntimeException', EmptyStackException: 'RuntimeException',
  NegativeArraySizeException: 'RuntimeException', ArrayIndexOutOfBoundsException: 'IndexOutOfBoundsException', StringIndexOutOfBoundsException: 'IndexOutOfBoundsException',
  CloneNotSupportedException: 'Exception', TimeoutException: 'Exception', ExecutionException: 'Exception', CompletionException: 'RuntimeException', CancellationException: 'IllegalStateException', RejectedExecutionException: 'RuntimeException', IllegalThreadStateException: 'IllegalArgumentException',
  ReflectiveOperationException: 'Exception', InstantiationException: 'ReflectiveOperationException', IllegalAccessException: 'ReflectiveOperationException', InvocationTargetException: 'ReflectiveOperationException', NoSuchMethodException: 'ReflectiveOperationException', ClassNotFoundException: 'ReflectiveOperationException',
  IOException: 'Exception', EOFException: 'IOException', UnsupportedEncodingException: 'IOException', InterruptedException: 'Exception', ConnectException: 'IOException', HttpTimeoutException: 'IOException', HttpConnectTimeoutException: 'HttpTimeoutException',
  GeneralSecurityException: 'Exception', NoSuchAlgorithmException: 'GeneralSecurityException', InvalidKeyException: 'GeneralSecurityException',
  BeansException: 'RuntimeException', NoSuchBeanDefinitionException: 'BeansException', NoUniqueBeanDefinitionException: 'NoSuchBeanDefinitionException',
  ResponseStatusException: 'RuntimeException', MissingApiVersionException: 'ResponseStatusException', InvalidApiVersionException: 'ResponseStatusException', NotAcceptableApiVersionException: 'InvalidApiVersionException',
  NoResourceFoundException: 'ServletException', HttpRequestMethodNotSupportedException: 'ServletException', DataAccessException: 'RuntimeException', DataIntegrityViolationException: 'DataAccessException', InvalidDataAccessResourceUsageException: 'DataAccessException',
  MethodArgumentNotValidException: 'Exception', HttpMessageNotReadableException: 'RuntimeException',
  HttpMediaTypeNotSupportedException: 'ServletException', MethodArgumentTypeMismatchException: 'RuntimeException', MissingServletRequestParameterException: 'Exception', HandlerMethodValidationException: 'ResponseStatusException',
  ServletException: 'Exception', ValidationException: 'RuntimeException', ConstraintDefinitionException: 'ValidationException', UnexpectedTypeException: 'ConstraintDeclarationException', ConstraintDeclarationException: 'ValidationException',
  InvalidDataAccessApiUsageException: 'DataAccessException', EmptyResultDataAccessException: 'DataAccessException', IncorrectResultSizeDataAccessException: 'DataAccessException',
  EntityNotFoundException: 'RuntimeException', LazyInitializationException: 'RuntimeException', JpaSystemException: 'DataAccessException', PropertyReferenceException: 'RuntimeException', HttpMessageNotWritableException: 'RuntimeException', TransactionException: 'RuntimeException', UnexpectedRollbackException: 'TransactionException', CannotCreateTransactionException: 'TransactionException', IllegalTransactionStateException: 'TransactionException', NestedTransactionNotSupportedException: 'CannotCreateTransactionException',
  DataAccessResourceFailureException: 'DataAccessException', JDBCConnectionException: 'RuntimeException', SQLException: 'Exception', SQLTransientConnectionException: 'SQLException',
  ConcurrencyFailureException: 'DataAccessException', PessimisticLockingFailureException: 'ConcurrencyFailureException', CannotAcquireLockException: 'PessimisticLockingFailureException', OptimisticLockingFailureException: 'ConcurrencyFailureException', ObjectOptimisticLockingFailureException: 'OptimisticLockingFailureException',
  QueryTimeoutException: 'DataAccessException', RedisConnectionFailureException: 'DataAccessException', RedisSystemException: 'DataAccessException',
  DateTimeException: 'RuntimeException', DateTimeParseException: 'DateTimeException', ZoneRulesException: 'DateTimeException', UnsupportedTemporalTypeException: 'DateTimeException',
  AuthenticationException: 'RuntimeException', UsernameNotFoundException: 'AuthenticationException', BadCredentialsException: 'AuthenticationException', AccountStatusException: 'AuthenticationException', LockedException: 'AccountStatusException', DisabledException: 'AccountStatusException',
  AuthenticationCredentialsNotFoundException: 'AuthenticationException', InsufficientAuthenticationException: 'AuthenticationException', AuthenticationServiceException: 'AuthenticationException', InternalAuthenticationServiceException: 'AuthenticationServiceException', ProviderNotFoundException: 'AuthenticationException',
  OAuth2AuthenticationException: 'AuthenticationException', InvalidBearerTokenException: 'OAuth2AuthenticationException', AccessDeniedException: 'RuntimeException', AuthorizationDeniedException: 'AccessDeniedException', CsrfException: 'AccessDeniedException', MissingCsrfTokenException: 'CsrfException', InvalidCsrfTokenException: 'CsrfException',
  JwtException: 'RuntimeException', BadJwtException: 'JwtException', JwtValidationException: 'BadJwtException', JwtEncodingException: 'JwtException',
  JacksonException: 'RuntimeException', StreamReadException: 'JacksonException', DatabindException: 'JacksonException', BufferOverflowException: 'RuntimeException', BufferUnderflowException: 'RuntimeException',
  AssertionError: 'Error', AssertionFailedError: 'AssertionError', MultipleFailuresError: 'AssertionFailedError', JUnitException: 'RuntimeException', ParameterResolutionException: 'JUnitException',
  AssertJMultipleFailuresError: 'MultipleFailuresError', JSONException: 'RuntimeException', MockitoException: 'RuntimeException', NotAMockException: 'MockitoException', NullInsteadOfMockException: 'NotAMockException', MissingMethodInvocationException: 'MockitoException', InvalidUseOfMatchersException: 'MockitoException', UnfinishedStubbingException: 'MockitoException', UnfinishedVerificationException: 'MockitoException', WrongTypeOfReturnValue: 'MockitoException', CannotStubVoidMethodWithReturnValue: 'MockitoException', UnnecessaryStubbingException: 'MockitoException', PotentialStubbingProblem: 'MockitoException',
  MockitoAssertionError: 'AssertionError', WantedButNotInvoked: 'MockitoAssertionError', NeverWantedButInvoked: 'MockitoAssertionError', TooManyActualInvocations: 'MockitoAssertionError', TooFewActualInvocations: 'MockitoAssertionError', MoreThanAllowedActualInvocations: 'MockitoAssertionError', NoInteractionsWanted: 'MockitoAssertionError', VerificationInOrderFailure: 'MockitoAssertionError', ArgumentsAreDifferent: 'AssertionFailedError',
  UnsatisfiedDependencyException: 'BeansException', MeterNotFoundException: 'RuntimeException',
  AsyncRequestNotUsableException: 'IOException', TaskRejectedException: 'RejectedExecutionException', InvocationRejectedException: 'RejectedExecutionException', RetryException: 'Exception', SpelEvaluationException: 'RuntimeException', SpelParseException: 'RuntimeException',
  KafkaException: 'RuntimeException', ListenerExecutionFailedException: 'KafkaException', BatchListenerFailedException: 'KafkaException', ConversionException: 'KafkaException', DeserializationException: 'KafkaException', SerializationException: 'RuntimeException', MessageHandlingException: 'RuntimeException', MessageConversionException: 'RuntimeException', RestClientException: 'RuntimeException', ResourceAccessException: 'RestClientException', UnknownContentTypeException: 'RestClientException', RestClientResponseException: 'RestClientException', HttpStatusCodeException: 'RestClientResponseException',
  HttpClientErrorException: 'HttpStatusCodeException', HttpServerErrorException: 'HttpStatusCodeException',
  ...Object.fromEntries(['BadRequest', 'Unauthorized', 'Forbidden', 'NotFound', 'MethodNotAllowed', 'NotAcceptable', 'Conflict', 'Gone', 'UnsupportedMediaType', 'UnprocessableContent', 'TooManyRequests'].map(n => [`HttpClientErrorException.${n}`, 'HttpClientErrorException'])),
  ...Object.fromEntries(['InternalServerError', 'NotImplemented', 'BadGateway', 'ServiceUnavailable', 'GatewayTimeout'].map(n => [`HttpServerErrorException.${n}`, 'HttpServerErrorException'])),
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
