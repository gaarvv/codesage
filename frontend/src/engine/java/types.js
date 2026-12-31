// What is known about types before anything runs. It's enough to find the mistakes a
// compiler would find. Where it isn't sure, a type is null, and nobody complains.
import { EXCEPTIONS } from './values.js'

export const type = (name, args = [], dims = 0) => ({ name, args, dims })
export const NOTHING = type('null')

const BOXES = { int: 'Integer', long: 'Long', double: 'Double', float: 'Float', boolean: 'Boolean', char: 'Character', byte: 'Byte', short: 'Short' }
const PLAIN = Object.fromEntries(Object.entries(BOXES).map(([a, b]) => [b, a]))
const SIZE = { byte: 1, char: 2, short: 2, int: 3, long: 4, float: 5, double: 6 }

export const isPrimitive = t => Boolean(t && !t.dims && t.name in BOXES)
export const isBox = t => Boolean(t && !t.dims && t.name in PLAIN)
/** int for both int and Integer; null for anything that isn't a plain value. */
export const plain = t => (!t || t.dims ? null : t.name in BOXES ? t.name : PLAIN[t.name] ?? null)
export const isText = t => Boolean(t && !t.dims && t.name === 'String')
const small = p => p in SIZE && SIZE[p] <= 3

/** The type of a sum of these two, or null if that isn't known. */
export function together(a, b) {
  const [x, y] = [plain(a), plain(b)]
  if (!(x in SIZE) || !(y in SIZE)) return null
  if (small(x) && small(y)) return type('int')
  return type(SIZE[x] > SIZE[y] ? x : y)
}

/** Java's own interfaces with exactly these methods to write, as name/number of values. */
export const FACES = {
  Comparable: ['compareTo/1'], Comparator: ['compare/2'], Runnable: ['run/0'], Callable: ['call/0'], Iterable: ['iterator/0'], Iterator: ['hasNext/0', 'next/0'],
  Supplier: ['get/0'], Function: ['apply/1'], BiFunction: ['apply/2'], UnaryOperator: ['apply/1'], BinaryOperator: ['apply/2'], Predicate: ['test/1'], BiPredicate: ['test/2'],
  AutoCloseable: ['close/0'], Closeable: ['close/0'], Consumer: ['accept/1'], BiConsumer: ['accept/2'], CommandLineRunner: ['run/1'], InvocationHandler: ['invoke/3'],
}

/** Java's own classes that somebody can extend, and what's still missing in them. */
export const HALF_DONE = { Clock: ['instant/0', 'getZone/0', 'withZone/1'] }

export const ABOVE = {
  ArrayList: ['List'], CopyOnWriteArrayList: ['List'], Stack: ['List'], LinkedList: ['List', 'Deque'], List: ['Collection'], ArrayDeque: ['Deque'], Deque: ['Queue'], PriorityQueue: ['Queue'], Queue: ['Collection'],
  HashSet: ['Set'], LinkedHashSet: ['HashSet'], TreeSet: ['SortedSet'], NavigableSet: ['SortedSet'], SortedSet: ['Set'], EnumSet: ['Set'], KeySetView: ['Set'], Set: ['Collection'], Collection: ['Iterable'], Iterable: [],
  HashMap: ['Map'], LinkedHashMap: ['HashMap'], TreeMap: ['SortedMap'], ConcurrentSkipListMap: ['SortedMap', 'ConcurrentMap'], NavigableMap: ['SortedMap'], SortedMap: ['Map'], ConcurrentHashMap: ['ConcurrentMap'], ConcurrentMap: ['Map'], EnumMap: ['Map'], Map: [],
  SecretKeySpec: ['SecretKey'], SecretKey: [],
  ReentrantLock: ['Lock'], Lock: [], ReentrantReadWriteLock: ['ReadWriteLock'], ReadWriteLock: [], Semaphore: [],
  CompletableFuture: ['Future'], Future: [], ExecutorService: ['Executor'], Executor: [], CountDownLatch: [], ThreadLocal: [], Thread: [], TimeUnit: [],
  ZoneOffset: ['ZoneId'], ZoneId: [], ByteArrayInputStream: ['InputStream'], BufferedInputStream: ['InputStream'], InputStream: [], ByteArrayOutputStream: ['OutputStream'], BufferedOutputStream: ['OutputStream'], OutputStream: [],
}
/** What the library's own methods throw, if Java wants somebody to deal with it. */
const LIBRARY_THROWS = Object.fromEntries(Object.entries({
  'Thread.sleep': 'InterruptedException', 'Semaphore.acquire': 'InterruptedException', 'Lock.lockInterruptibly': 'InterruptedException', 'ReentrantLock.lockInterruptibly': 'InterruptedException', 'Callable.call': 'Exception',
  'Constructor.newInstance': 'InstantiationException IllegalAccessException InvocationTargetException', 'Method.invoke': 'IllegalAccessException InvocationTargetException', 'Class.getDeclaredMethod': 'NoSuchMethodException', 'Class.getDeclaredConstructor': 'NoSuchMethodException', 'Field.get': 'IllegalAccessException', 'Field.set': 'IllegalAccessException',
  'ClientHttpRequestExecution.execute': 'IOException', 'ClientHttpResponse.getStatusCode': 'IOException', 'ClientHttpResponse.getStatusText': 'IOException', 'ClientHttpResponse.getBody': 'IOException',
  'FilterChain.doFilter': 'IOException ServletException', 'HttpServletRequest.getInputStream': 'IOException', 'HttpServletResponse.sendError': 'IOException', 'HttpServletResponse.getWriter': 'IOException',
  'Thread.join': 'InterruptedException', 'Future.get': 'InterruptedException ExecutionException', 'CompletableFuture.get': 'InterruptedException ExecutionException', 'CountDownLatch.await': 'InterruptedException', 'TimeUnit.sleep': 'InterruptedException',
  'ExecutorService.awaitTermination': 'InterruptedException', 'ExecutorService.invokeAll': 'InterruptedException',
  ...Object.fromEntries(['InputStream', 'BufferedInputStream'].flatMap(c => ['read', 'readNBytes', 'readAllBytes', 'available', 'skip', 'reset', 'close'].map(m => [`${c}.${m}`, 'IOException']))),
  ...Object.fromEntries(['OutputStream', 'BufferedOutputStream'].flatMap(c => ['write', 'flush', 'close'].map(m => [`${c}.${m}`, 'IOException']))),
  'ByteArrayInputStream.readNBytes': 'IOException', 'ByteArrayInputStream.close': 'IOException', 'ByteArrayOutputStream.writeTo': 'IOException', 'ByteArrayOutputStream.close': 'IOException', 'ByteArrayOutputStream.write': 'IOException',
  'SseEmitter.send': 'IOException', 'MockMvc.perform': 'Exception', 'ResultActions.andExpect': 'Exception', 'ResultActions.andExpectAll': 'Exception', 'ResultActions.andDo': 'Exception', 'MockHttpServletResponse.getContentAsString': 'UnsupportedEncodingException', 'AutoCloseable.close': 'Exception',
  'Mac.getInstance': 'NoSuchAlgorithmException', 'Mac.init': 'InvalidKeyException', 'MessageDigest.getInstance': 'NoSuchAlgorithmException',
}).map(([what, names]) => [what, names.split(' ').map(name => ({ name, args: [], dims: 0 }))]))

/** Of the three write() of a ByteArrayOutputStream, only the one for a whole array says that it may fail. And get(n, unit) may be too late. */
export function libraryThrows(owner, method, given) {
  const what = LIBRARY_THROWS[`${owner}.${method}`]
  if (owner === 'ByteArrayOutputStream' && method === 'write' && !(given.length === 1 && (!given[0] || given[0].dims))) return undefined
  // Whoever says how long they want to wait can be interrupted meanwhile.
  if (/^try(Acquire|Lock)$/.test(method) && given.length >= 2) return [type('InterruptedException')]
  if (/Future$/.test(owner) && method === 'get' && given.length === 2) return [...what, type('TimeoutException')]
  return what
}

/** Is ArrayList a List? */
export const under = (a, b) => a === b || (ABOVE[a] ?? []).some(x => under(x, b))

/** Reads "int size; 0 get": what comes back, then the methods. A number is one of the type's own arguments. */
const read = text => Object.assign(Object.create(null), Object.fromEntries(text.split(';').flatMap(part => { const [gives, ...names] = part.trim().split(/ +/); return names.map(n => [n, gives]) })))
const GIVES = Object.fromEntries(Object.entries({
  Object: 'int hashCode; String toString; boolean equals',
  String: 'int length indexOf lastIndexOf compareTo compareToIgnoreCase; boolean isEmpty isBlank equalsIgnoreCase contains startsWith endsWith matches; char charAt; String trim strip toUpperCase toLowerCase substring replace replaceAll replaceFirst repeat concat formatted; String[] split; char[] toCharArray; byte[] getBytes; IntStream chars',
  StringBuilder: 'StringBuilder append insert reverse replace delete deleteCharAt; int length indexOf; char charAt; boolean isEmpty',
  Collection: 'int size; boolean isEmpty contains containsAll add addAll removeIf removeAll retainAll; Iterator<0> iterator; Stream<0> stream',
  List: '0 get set getFirst getLast removeFirst removeLast; int indexOf lastIndexOf; List<0> subList reversed',
  SortedSet: '0 first last floor ceiling lower higher pollFirst pollLast',
  Queue: '0 poll peek element; boolean offer',
  Deque: '0 pop peekFirst peekLast pollFirst pollLast getFirst getLast removeFirst removeLast; boolean offerFirst offerLast; Iterator<0> descendingIterator',
  Stack: '0 push pop peek; boolean empty; int search',
  Map: '1 get getOrDefault put putIfAbsent computeIfAbsent computeIfPresent compute merge; int size; boolean isEmpty containsKey containsValue; Set<0> keySet; Collection<1> values; Set<Entry<0,1>> entrySet',
  LinkedHashMap: 'Entry<0,1> firstEntry lastEntry pollFirstEntry pollLastEntry; 1 putFirst putLast', LinkedHashSet: '0 getFirst getLast removeFirst removeLast',
  SortedMap: '0 firstKey lastKey floorKey ceilingKey lowerKey higherKey; Entry<0,1> firstEntry lastEntry floorEntry ceilingEntry lowerEntry higherEntry pollFirstEntry pollLastEntry',
  Entry: '0 getKey; 1 getValue', Iterator: 'boolean hasNext; 0 next',
  Optional: '0 get orElse orElseGet orElseThrow; boolean isPresent isEmpty; Optional<0> filter or', OptionalInt: 'int getAsInt orElse orElseThrow; boolean isPresent isEmpty', OptionalLong: 'long getAsLong orElse orElseThrow; boolean isPresent isEmpty', OptionalDouble: 'double getAsDouble orElse orElseThrow; boolean isPresent isEmpty',
  Stream: 'Stream<0> filter sorted distinct limit skip peek takeWhile dropWhile; long count; boolean anyMatch allMatch noneMatch; Optional<0> findFirst findAny max min; List<0> toList; IntStream mapToInt; LongStream mapToLong; DoubleStream mapToDouble',
  IntStream: 'int sum; long count; OptionalInt max min findFirst findAny; OptionalDouble average; IntStream filter map sorted distinct limit skip peek takeWhile dropWhile; Stream<Integer> boxed; boolean anyMatch allMatch noneMatch; int[] toArray; DoubleStream mapToDouble asDoubleStream; LongStream mapToLong asLongStream',
  LongStream: 'long sum count; OptionalLong max min; OptionalDouble average; Stream<Long> boxed; long[] toArray', DoubleStream: 'double sum; long count; OptionalDouble max min average; Stream<Double> boxed; double[] toArray',
  AtomicInteger: 'int get incrementAndGet getAndIncrement decrementAndGet getAndDecrement addAndGet getAndAdd updateAndGet getAndUpdate accumulateAndGet getAndSet intValue; boolean compareAndSet',
  AtomicLong: 'long get incrementAndGet getAndIncrement decrementAndGet getAndDecrement addAndGet getAndAdd updateAndGet getAndUpdate accumulateAndGet getAndSet longValue; int intValue; boolean compareAndSet',
  AtomicBoolean: 'boolean get getAndSet compareAndSet', AtomicReference: '0 get getAndSet updateAndGet getAndUpdate accumulateAndGet; boolean compareAndSet', LongAdder: 'long sum longValue; int intValue',
  Integer: 'int intValue compareTo; long longValue; double doubleValue', Long: 'int intValue compareTo; long longValue; double doubleValue', Double: 'int intValue compareTo; long longValue; double doubleValue', Boolean: 'boolean booleanValue', Character: 'char charValue; int compareTo',
  Lock: 'boolean tryLock', ReentrantLock: 'boolean isLocked isHeldByCurrentThread; int getHoldCount', ReadWriteLock: 'Lock readLock writeLock', Semaphore: 'boolean tryAcquire; int availablePermits drainPermits',
  LocalTime: 'int getHour getMinute getSecond compareTo; boolean isBefore isAfter; LocalTime plusHours minusHours plusMinutes minusMinutes plusSeconds minusSeconds truncatedTo', LocalDate: 'int getYear getMonthValue getDayOfMonth getDayOfYear lengthOfMonth compareTo; boolean isBefore isAfter isEqual isLeapYear; DayOfWeek getDayOfWeek; LocalDate plusDays minusDays plusWeeks minusWeeks plusMonths minusMonths plusYears minusYears withDayOfMonth; LocalDateTime atTime', LocalDateTime: 'int getHour getMinute getSecond getYear getMonthValue getDayOfMonth compareTo; boolean isBefore isAfter isEqual; DayOfWeek getDayOfWeek; LocalDateTime plusDays minusDays plusHours minusHours plusMinutes minusMinutes plusSeconds minusSeconds plusMonths minusMonths plusYears minusYears withDayOfMonth withHour withMinute withSecond truncatedTo; LocalDate toLocalDate; LocalTime toLocalTime; ZonedDateTime atZone', DayOfWeek: 'int getValue; String name', ChronoUnit: 'long between; String name', OffsetDateTime: 'LocalDateTime toLocalDateTime; Instant toInstant; ZoneOffset getOffset; long toEpochSecond; boolean isBefore isAfter isEqual',
  Class: 'String getSimpleName getName; boolean isInterface isAnnotation isRecord isEnum isArray isPrimitive isInstance isAssignableFrom isAnnotationPresent; 0 cast; Class getSuperclass getComponentType; Class[] getInterfaces; ClassLoader getClassLoader; Constructor[] getDeclaredConstructors; Constructor getDeclaredConstructor; Method[] getDeclaredMethods; Method getDeclaredMethod; Field[] getDeclaredFields; RecordComponent[] getRecordComponents; 0[] getEnumConstants',
  Constructor: 'String getName; Class getDeclaringClass; int getParameterCount; Class[] getParameterTypes; Parameter[] getParameters; boolean isAnnotationPresent; void setAccessible',
  Method: 'String getName; Class getDeclaringClass getReturnType; int getParameterCount; Class[] getParameterTypes; Parameter[] getParameters; boolean isAnnotationPresent; void setAccessible',
  Parameter: 'String getName; Class getType; boolean isAnnotationPresent', Field: 'String getName; Class getType; boolean isAnnotationPresent; void setAccessible set', RecordComponent: 'String getName; Class getType; Method getAccessor; boolean isAnnotationPresent', ParameterizedType: 'Type[] getActualTypeArguments; Type getRawType; String getTypeName',
  Thread: 'String getName; boolean isVirtual isDaemon isAlive isInterrupted; long threadId; void start run join interrupt setName setDaemon', ThreadBuilder: 'ThreadBuilder name daemon; Thread start unstarted', ThreadLocal: '0 get; void set remove',
  Future: '0 get resultNow; boolean isDone isCancelled cancel', CompletableFuture: '0 join getNow; boolean isCompletedExceptionally complete completeExceptionally; CompletableFuture<0> exceptionally whenComplete orTimeout completeOnTimeout; CompletableFuture<Void> thenAccept thenRun',
  ExecutorService: 'boolean isShutdown isTerminated awaitTermination; void execute shutdown close', CountDownLatch: 'long getCount; void countDown', TimeUnit: 'long toMillis toSeconds toMinutes toNanos',
  InputStream: 'int read available; byte[] readNBytes readAllBytes; long skip; void close', OutputStream: 'void write flush close', ByteArrayOutputStream: 'byte[] toByteArray; int size; String toString; void write writeBytes writeTo reset flush close',
  Mac: 'byte[] doFinal', SecretKeySpec: 'String getAlgorithm getFormat; byte[] getEncoded', ByteBuffer: 'ByteBuffer put putLong putInt putShort flip rewind; long getLong; int getInt remaining position capacity limit; short getShort; boolean hasRemaining; byte[] array', CRC32: 'long getValue; void update reset', SecureRandom: 'int nextInt; boolean nextBoolean; void nextBytes', MessageDigest: 'byte[] digest', Encoder: 'String encodeToString; Encoder withoutPadding', Decoder: 'byte[] decode', HexFormat: 'String formatHex; byte[] parseHex',
  OngoingStubbing: 'OngoingStubbing<0> thenReturn thenThrow thenAnswer thenCallRealMethod then', Stubber: 'Stubber doReturn doThrow doAnswer doNothing', ArgumentCaptor: '0 capture getValue; List<0> getAllValues', RepetitionInfo: 'int getCurrentRepetition getTotalRepetitions', TestInfo: 'String getDisplayName',
  MockMvc: 'ResultActions perform', ResultActions: 'ResultActions andExpect andExpectAll andDo; MvcResult andReturn', MvcResult: 'MockHttpServletResponse getResponse', MockHttpServletResponse: 'int getStatus; String getContentAsString getHeader getContentType getErrorMessage getRedirectedUrl',
  ZonedDateTime: 'int getHour getMinute getSecond getYear getMonthValue getDayOfMonth compareTo; boolean isBefore isAfter isEqual; LocalDateTime toLocalDateTime; LocalDate toLocalDate; LocalTime toLocalTime; Instant toInstant; long toEpochSecond; ZonedDateTime plusDays minusDays plusWeeks minusWeeks plusHours minusHours plusMinutes minusMinutes plusSeconds minusSeconds plus minus withZoneSameInstant truncatedTo; ZoneId getZone; OffsetDateTime toOffsetDateTime; DayOfWeek getDayOfWeek', ZoneId: 'String getId',
  Duration: 'long toMinutes toHours toDays getSeconds toSeconds toMillis toNanos; int compareTo; boolean isNegative isZero isPositive; Duration plus minus plusMillis plusSeconds plusMinutes plusHours plusDays minusMillis minusSeconds minusMinutes multipliedBy negated abs', Instant: 'long getEpochSecond toEpochMilli; boolean isBefore isAfter; Instant truncatedTo', Clock: 'Instant instant; long millis; ZoneId getZone; Clock withZone',
}).map(([name, text]) => [name, read(text)]))
const STATIC = Object.fromEntries(Object.entries({
  Integer: 'int hashCode parseInt compare signum sum max min; Integer valueOf; String toString toBinaryString toOctalString toHexString', Long: 'long parseLong sum max min; int hashCode compare signum; Long valueOf; String toString toBinaryString toOctalString toHexString', Double: 'double parseDouble sum max min; int hashCode compare; Double valueOf; String toString',
  Boolean: 'boolean parseBoolean; int hashCode; Boolean valueOf; String toString', Character: 'boolean isDigit isLetter isLetterOrDigit isWhitespace isUpperCase isLowerCase; char toUpperCase toLowerCase; int getNumericValue compare hashCode; Character valueOf; String toString',
  String: 'String valueOf format join', System: 'long currentTimeMillis nanoTime; String lineSeparator', Objects: 'boolean equals isNull nonNull; int hash hashCode compare; String toString',
  Math: 'double sqrt pow floor ceil random log log10 exp hypot sin cos tan asin acos atan atan2 cbrt toRadians toDegrees; int toIntExact', IntStream: 'IntStream range rangeClosed of iterate generate', OptionalInt: 'OptionalInt of empty', OptionalLong: 'OptionalLong of empty', OptionalDouble: 'OptionalDouble of empty', Arrays: 'String toString; boolean equals', Collections: 'int frequency',
  Thread: 'Thread currentThread startVirtualThread; ThreadBuilder ofVirtual ofPlatform; void sleep', Executors: 'ExecutorService newFixedThreadPool newSingleThreadExecutor newCachedThreadPool newVirtualThreadPerTaskExecutor', CompletableFuture: 'CompletableFuture<Void> runAsync allOf',
  Mac: 'Mac getInstance', ByteBuffer: 'ByteBuffer allocate wrap', MessageDigest: 'MessageDigest getInstance; boolean isEqual', Base64: 'Encoder getEncoder getUrlEncoder; Decoder getDecoder getUrlDecoder', HexFormat: 'HexFormat of',
  LocalTime: 'LocalTime now of parse', LocalDate: 'LocalDate now of parse', LocalDateTime: 'LocalDateTime now of parse', Instant: 'Instant now ofEpochSecond ofEpochMilli parse', ZonedDateTime: 'ZonedDateTime now of ofInstant', ZoneId: 'ZoneId of systemDefault', Duration: 'Duration ofSeconds ofMinutes ofHours ofDays ofMillis between', Clock: 'Clock systemUTC systemDefaultZone fixed system',
}).map(([name, text]) => [name, read(text)]))

/** Turns "Set<Entry<0,1>>" into a type, with the arguments of the value it was called on. */
function fill(text, args) {
  let at = 0
  const next = () => {
    const [word] = /^\w+/.exec(text.slice(at))
    at += word.length
    const inner = []
    if (text[at] === '<') { do { at++; inner.push(next()) } while (text[at] === ','); at++ }
    return /^\d$/.test(word) ? args[word] ?? null : type(word, inner.map(t => t ?? type('?')))
  }
  const made = next()
  return made && text.endsWith('[]') ? { ...made, dims: 1 } : made
}
const search = (name, method) => GIVES[name]?.[method] ?? (ABOVE[name] ?? []).map(up => search(up, method)).find(Boolean)
/** What a library's method gives back, or null if that isn't known. */
export function gives(t, method) {
  if (!t || t.dims) return null
  const text = search(t.name, method) ?? (t.name in GIVES || t.name in ABOVE ? GIVES.Object[method] : null)
  return text ? fill(text, t.args) : null
}
export function givesStatic(name, method, given) {
  if (name === 'Math') {
    if (['max', 'min'].includes(method)) return together(given[0], given[1])
    if (['abs', 'negateExact', 'incrementExact', 'decrementExact'].includes(method)) return together(given[0], given[0])
    if (['addExact', 'subtractExact', 'multiplyExact', 'floorDiv', 'ceilDiv'].includes(method)) return together(given[0], given[1])
    if (method === 'floorMod') return plain(given[1]) === 'int' ? type('int') : together(given[0], given[1])
    if (method === 'round') return plain(given[0]) === 'float' ? type('int') : plain(given[0]) ? type('long') : null
  }
  const text = STATIC[name]?.[method]
  return text ? fill(text, []) : null
}
const CONSTANTS = { Integer: 'int', Long: 'long', Math: 'double' }
export const constantOf = name => (CONSTANTS[name] ? type(CONSTANTS[name]) : null)
/** What a for loop finds in it. */
export const elementOf = t => (!t ? null : t.dims ? { ...t, dims: t.dims - 1 } : under(t.name, 'Iterable') ? t.args[0] ?? null : null)

/** Everything that needs the learner's own classes. */
export function createTypes(classes) {
  const parentsOf = cls => [cls.parent, ...cls.supers].filter(Boolean)
  /** Is a class one of these, or a child of one? null if it has parents nobody knows. */
  function isA(name, wanted) {
    if (name === wanted || wanted === 'Object') return true
    const cls = classes.get(name)
    if (!cls) return name in EXCEPTIONS ? (EXCEPTIONS[name] ? isA(EXCEPTIONS[name], wanted) : false) : name in ABOVE && wanted in ABOVE ? under(name, wanted) : null
    const above = parentsOf(cls).map(p => isA(p.name, wanted))
    if (cls.kind === 'enum' && wanted === 'Enum') return true
    return above.includes(true) ? true : above.includes(null) ? null : false
  }
  const swap = (t, names) => (!t ? null : names.has(t.name) ? (t.dims ? null : names.get(t.name)) : t.args.length ? { ...t, args: t.args.map(a => swap(a, names) ?? type('?')) } : t)
  const names = (cls, args) => new Map((cls.typeParams ?? []).map((n, i) => [n, args[i] && args[i].name !== '?' ? args[i] : null]))
  /** The type `t` as its parent `owner` sees it, so that T becomes String. */
  function viewed(t, owner) {
    const cls = classes.get(t.name)
    if (!cls) return null
    if (cls === owner) return names(cls, t.args)
    for (const p of parentsOf(cls)) { const found = viewed(swap(p, names(cls, t.args)) ?? p, owner); if (found) return found }
    return null
  }
  const family = (cls, seen = new Set()) => {
    if (!cls || seen.has(cls)) return []
    seen.add(cls)
    return [cls, ...parentsOf(cls).flatMap(p => family(classes.get(p.name), seen))]
  }

  /**
   * Can a value of type `from` go into `to`? 'yes', or null if that isn't known,
   * 'lossy' if some of it could get lost, or 'no'.
   */
  function fits(from, to, isParam = () => false) {
    const library = t => t.name in ABOVE && !classes.has(t.name) // Their own Lock or Queue takes the place of ours.
    if (!from || !to || isParam(from.name) || isParam(to.name) || ['?', 'var', 'Object'].includes(to.name) || from.name === '?') return null
    if (from.name === 'null') return isPrimitive(to) ? 'no' : 'yes'
    if (from.name === 'void' || (from.name === 'Object' && !from.dims)) return 'no'
    if (from.dims !== to.dims) return from.name === 'Object' ? null : 'no'
    if (from.dims) return isPrimitive({ ...from, dims: 0 }) || isPrimitive({ ...to, dims: 0 }) ? (from.name === to.name ? 'yes' : 'no') : null
    const [p, q] = [plain(from), plain(to)]
    if (isPrimitive(to)) {
      if (!p) return isText(from) || classes.has(from.name) || library(from) ? 'no' : null
      if (p === q) return 'yes'
      if (p === 'boolean' || q === 'boolean') return 'no'
      if (from.fixed && (p === 'int' || p === 'char') && small(q)) return 'yes' // char c = 65, byte b = '\n'
      return q === 'char' || (q === 'short' && p === 'char') || SIZE[p] > SIZE[q] ? 'lossy' : 'yes'
    }
    if (q) {
      if (p) return p === q || (from.fixed && p === 'int' && small(q)) ? 'yes' : 'no'
      return isText(from) || classes.has(from.name) || library(from) ? 'no' : null
    }
    if (isText(to)) return isText(from) ? 'yes' : p || classes.has(from.name) || library(from) ? 'no' : null
    if (classes.has(to.name)) {
      if (p || isText(from) || library(from)) return 'no'
      return { true: 'yes', false: 'no', null: null }[isA(from.name, to.name)]
    }
    if (library(to)) return p || isText(from) ? 'no' : library(from) ? (under(from.name, to.name) ? 'yes' : 'no') : null
    if (to.name === 'ResponseEntity') return from.name === to.name ? 'yes' : p || isText(from) || classes.has(from.name) || library(from) ? 'no' : null
    return null
  }
  return { isA, fits, family, viewed, swap, parentsOf }
}
