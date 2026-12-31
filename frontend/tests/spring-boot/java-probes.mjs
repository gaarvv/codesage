// Programs about Java itself: queues, maps, classes inside classes, patterns, locks.
// Real Java and the browser version must say the same, line by line.

const says = (body, more = '') => `${more}
@RestController
class Probe {
  private final List<String> out = new ArrayList<>();
  private void say(Object... values) { out.add(Arrays.stream(values).map(String::valueOf).collect(Collectors.joining(" "))); }
  private void fails(Runnable action) { try { action.run(); out.add("fine"); } catch (RuntimeException e) { out.add(e.getClass().getSimpleName() + ": " + e.getMessage()); } }
  @GetMapping("/") List<String> go() throws Exception {
${body}
    return out;
  }
}`
const java = (name, body, more) => ({ name, code: says(body, more), requests: [['GET', '/']] })

const LABELS = `
@Retention(RetentionPolicy.RUNTIME) @interface Secret { }
@Retention(RetentionPolicy.RUNTIME) @Target({ElementType.TYPE, ElementType.METHOD, ElementType.PARAMETER}) @interface Named { String value() default "none"; int[] sizes() default {1, 2}; boolean loud() default false; Mood mood() default Mood.CALM; }
@interface Lost { }
enum Mood { CALM, WILD }
interface Speaker { String speak(String word, int times); default String bow() { return "bows"; } int count(); void quiet(); }
@Named("loud one") @Lost
class Loud implements Speaker, Comparable<Loud> {
  private int calls;
  private String secret = "hush";
  Loud() { }
  @Named(value = "speaks", sizes = 7, loud = true, mood = Mood.WILD) public String speak(String word, int times) { calls++; if (times < 0) throw new IllegalArgumentException("times is " + times); return word.toUpperCase().repeat(times); }
  public int count() { return calls; }
  public void quiet() { calls = 0; }
  public int compareTo(Loud other) { return 0; }
  static String hello(String name) { return "hello " + name; }
}
class Pair { final String a; final List<String> b; Pair(@Named("first") String a, List<String> b) { this.a = a; this.b = b; } }
record Card(String name, @Secret String pin, int points) { }
abstract class Shape { abstract double area(); }
class Square extends Shape { double area() { return 4; } }`
const tried = body => `try { ${body} } catch (ReflectiveOperationException e) { say(e.getClass().getSimpleName(), e.getMessage(), e.getCause()); } catch (RuntimeException e) { say(e.getClass().getSimpleName(), e.getMessage()); }`

export const JAVA = [
  java('waiting with a limit, and who may call', `
    Object lock = new Object();
    long began = System.currentTimeMillis();
    synchronized (lock) { lock.wait(120); }
    long took = System.currentTimeMillis() - began;
    say(took >= 119, took < 1000);
    fails(() -> lock.notifyAll());
    fails(() -> lock.notify());
    fails(() -> { try { lock.wait(5); } catch (InterruptedException e) { throw new IllegalStateException(e); } });
    synchronized (this) { notify(); notifyAll(); fails(() -> { try { wait(-1); } catch (InterruptedException e) { throw new IllegalStateException(e); } }); }
    synchronized (lock) { synchronized (this) { lock.notifyAll(); } }
    say("done");`),
  java('lines, buffers as keys, and a map for several threads', `
    say("".lines().count(), "a\\nb\\n".lines().toList(), "a\\n\\nb".lines().count(), "x\\r\\ny".lines().toList(), "\\n".lines().count());
    Map<ByteBuffer, Integer> seen = new HashMap<>();
    seen.put(ByteBuffer.wrap("ab".getBytes()), 1);
    seen.put(ByteBuffer.wrap("ab".getBytes()), 2);
    seen.put(ByteBuffer.wrap("abc".getBytes()), 3);
    say(seen.size(), seen.get(ByteBuffer.wrap("ab".getBytes())), seen.containsKey(ByteBuffer.wrap("b".getBytes())), ByteBuffer.wrap("ab".getBytes()).equals(ByteBuffer.wrap("ab".getBytes())));
    ConcurrentSkipListMap<String, Integer> sorted = new ConcurrentSkipListMap<>(Map.of("b", 2, "a", 1, "c", 3));
    say(sorted, sorted.firstKey(), sorted.floorKey("bb"), sorted.tailMap("b"), sorted.headMap("b"));
    for (String k : sorted.keySet()) { if (k.equals("a")) sorted.remove("b"); }
    say(sorted, sorted.computeIfAbsent("d", k -> 4));
    fails(() -> sorted.put("x", null));
    fails(() -> sorted.put(null, 1));`),
  java('numbers that run over, in place', `
    int f = 0x31323334; f *= 0x5bd1e995; say(f); f ^= f >>> 24; f += Integer.MAX_VALUE; say(f); f -= Integer.MIN_VALUE; say(f);
    int g = 7; g *= 3000000000L; say(g); g += 5000000000L; say(g); g *= 1.5; say(g);
    byte b = 100; b += 100; say(b); b *= 3; say(b); short s = 30000; s += 10000; say(s); Integer boxed = Integer.MAX_VALUE; boxed += 2; say(boxed);
    int[] from = {1, 2, 3, 4, 5}; int[] to = new int[6]; System.arraycopy(from, 1, to, 2, 3); say(Arrays.toString(to)); System.arraycopy(from, 0, from, 1, 4); say(Arrays.toString(from));
    fails(() -> System.arraycopy(from, 3, to, 0, 4)); fails(() -> System.arraycopy(from, 0, to, 4, 4));`),
  java('checksums', `
    CRC32 sum = new CRC32();
    say(sum.getValue());
    sum.update("123456789".getBytes(StandardCharsets.UTF_8));
    say(sum.getValue(), Long.toHexString(sum.getValue()), (int) sum.getValue());
    sum.update(65);
    say(sum.getValue());
    sum.reset();
    sum.update("xabcx".getBytes(), 1, 3);
    say(sum.getValue());
    CRC32 other = new CRC32();
    ByteBuffer three = ByteBuffer.wrap("abc".getBytes());
    other.update(three);
    say(other.getValue() == sum.getValue(), three.remaining());
    CRC32 bad = new CRC32();
    fails(() -> bad.update(new byte[2], 1, 5));`),
  java('numbers in a buffer', `
    ByteBuffer b = ByteBuffer.allocate(30);
    b.putInt(-2).putLong(1234567890123L).put((byte) 200).putShort((short) 77).put("ab".getBytes());
    say(b.position(), b.remaining(), b.limit(), b.capacity());
    b.flip();
    say(b.getInt(), b.getLong(), b.get(), b.getShort(), b.remaining());
    byte[] two = new byte[2];
    b.get(two);
    say(new String(two), b.hasRemaining());
    fails(() -> b.get());
    fails(() -> b.getInt());
    say(ByteBuffer.wrap(new byte[]{0, 0, 1, 2}).getInt(), Arrays.toString(ByteBuffer.allocate(4).putInt(-1).array()));
    fails(() -> ByteBuffer.allocate(3).putInt(1));`),
  java('a class looks at itself', `
    Class<?> loud = Loud.class;
    say(loud.getSimpleName(), loud.isInterface(), Speaker.class.isInterface(), Card.class.isRecord(), Mood.class.isEnum(), Secret.class.isAnnotation(), int.class.isPrimitive(), int[].class.getSimpleName(), Loud[].class.isArray());
    say(Speaker.class.isAssignableFrom(loud), loud.isAssignableFrom(Speaker.class), Object.class.isAssignableFrom(loud), Collection.class.isAssignableFrom(List.class), String.class.isAssignableFrom(Integer.class));
    say(Arrays.stream(loud.getInterfaces()).map(Class::getSimpleName).toList(), Square.class.getSuperclass().getSimpleName(), loud.getSuperclass().getSimpleName(), Speaker.class.getSuperclass());
    say(new Loud().getClass() == loud, loud.isInstance(new Loud()), loud.isInstance("x"), loud.equals(Loud.class), new Loud().getClass().getSimpleName());
    say(Arrays.stream(loud.getDeclaredMethods()).map(m -> m.getName()).filter(n -> !n.equals("compareTo")).sorted().toList());
    Map<Class<?>, String> names = new LinkedHashMap<>();
    names.put(Loud.class, "a"); names.put(Speaker.class, "b"); names.put(new Loud().getClass(), "c");
    say(names.size(), names.get(Loud.class));`, LABELS),
  java('annotations of your own', `
    say(Loud.class.isAnnotationPresent(Named.class), Loud.class.isAnnotationPresent(Lost.class), Loud.class.isAnnotationPresent(Secret.class), Loud.class.getAnnotation(Lost.class));
    Named named = Loud.class.getAnnotation(Named.class);
    say(named.value(), Arrays.toString(named.sizes()), named.loud(), named.mood());
    ${tried(`Named on = Loud.class.getDeclaredMethod("speak", String.class, int.class).getAnnotation(Named.class); say(on.value(), Arrays.toString(on.sizes()), on.loud(), on.mood(), on.annotationType().getSimpleName());`)}
    say(Pair.class.getDeclaredConstructors()[0].getParameters()[0].getAnnotation(Named.class).value(), Pair.class.getDeclaredConstructors()[0].getParameters()[1].isAnnotationPresent(Named.class));`, LABELS),
  java('constructors and their parameters', `
    Constructor<?> how = Pair.class.getDeclaredConstructors()[0];
    say(how.getParameterCount(), Arrays.stream(how.getParameterTypes()).map(Class::getSimpleName).toList(), Arrays.stream(how.getParameters()).map(p -> p.getName() + ":" + p.getType().getSimpleName()).toList());
    ParameterizedType full = (ParameterizedType) how.getParameters()[1].getParameterizedType();
    say(((Class<?>) full.getActualTypeArguments()[0]).getSimpleName(), how.getParameters()[0].getParameterizedType() instanceof ParameterizedType, how.getParameters()[1].getParameterizedType() instanceof ParameterizedType);
    ${tried('Pair pair = (Pair) how.newInstance("x", List.of("y")); say(pair.a, pair.b);')}
    ${tried('how.newInstance("x");')}
    ${tried('how.newInstance(1, List.of());')}
    ${tried('say(Shape.class.getDeclaredConstructors().length); Shape.class.getDeclaredConstructors()[0].newInstance();')}
    ${tried('Object[] none = {}; say(Loud.class.getDeclaredConstructor().newInstance(none).count());')}
    ${tried('Loud.class.getDeclaredConstructor(String.class);')}`, LABELS),
  java('methods found by name', `
    Loud loud = new Loud();
    ${tried('Method speak = Loud.class.getDeclaredMethod("speak", String.class, int.class); say(speak.getName(), speak.getReturnType().getSimpleName(), speak.getParameterCount(), speak.invoke(loud, "ha", 3), speak.invoke(loud, new Object[] { "ho", 1 }));')}
    ${tried('Method speak = Speaker.class.getDeclaredMethod("speak", String.class, int.class); say(speak.invoke(loud, "hi", 2), speak.isAnnotationPresent(Named.class)); speak.invoke(loud, "ha", -1);')}
    ${tried('Loud.class.getDeclaredMethod("speak", String.class, int.class).invoke("text", "ha", 1);')}
    ${tried('Loud.class.getDeclaredMethod("speak", String.class, int.class).invoke(loud, "ha");')}
    ${tried('Loud.class.getDeclaredMethod("sing");')}
    ${tried('say(Loud.class.getDeclaredMethod("quiet").invoke(loud), Loud.class.getDeclaredMethod("count").invoke(loud), Loud.class.getDeclaredMethod("hello", String.class).invoke(null, "Ada"), Loud.class.getDeclaredMethod("quiet").getReturnType() == void.class);')}`, LABELS),
  java('the parts of a record', `
    Card card = new Card("Ada", "1234", 7);
    StringBuilder line = new StringBuilder();
    for (RecordComponent part : card.getClass().getRecordComponents()) {
      ${tried('line.append(part.getName()).append("=").append(part.isAnnotationPresent(Secret.class) ? "***" : part.getAccessor().invoke(card)).append(" ").append(part.getType().getSimpleName()).append(";");')}
    }
    say(line, Loud.class.getRecordComponents());
    ${tried('Field hidden = Loud.class.getDeclaredFields()[1]; hidden.setAccessible(true); Loud loud = new Loud(); hidden.set(loud, "found"); say(hidden.getName(), hidden.getType().getSimpleName(), hidden.get(loud));')}
    ${tried('Loud.class.getDeclaredFields()[1].get(new Loud());').replace('e.getMessage()', '"private"')}`, LABELS),
  java('proxies', `
    Loud real = new Loud();
    List<String> seen = new ArrayList<>();
    InvocationHandler handler = (proxy, method, args) -> {
      seen.add(method.getName() + (args == null ? "" : Arrays.toString(args)));
      if (method.getName().equals("toString")) return "a stand-in";
      if (method.getName().equals("bow")) return "no";
      return method.invoke(real, args);
    };
    Speaker speaker = (Speaker) Proxy.newProxyInstance(Speaker.class.getClassLoader(), new Class<?>[] { Speaker.class }, handler);
    say(speaker.speak("hi", 2), speaker.bow(), speaker.count(), speaker);
    speaker.quiet();
    say(seen, real.count(), speaker instanceof Speaker, Proxy.isProxyClass(speaker.getClass()), Proxy.isProxyClass(Loud.class));
    Speaker broken = (Speaker) Proxy.newProxyInstance(Speaker.class.getClassLoader(), new Class<?>[] { Speaker.class }, (proxy, method, args) -> null);
    say(Proxy.getInvocationHandler(speaker) == handler, broken.speak("x", 1));
    try { Proxy.getInvocationHandler("text"); } catch (IllegalArgumentException e) { say(e.getMessage()); }
    fails(() -> broken.quiet());
    try { broken.count(); } catch (NullPointerException e) { say("no number"); }
    fails(() -> Proxy.newProxyInstance(Loud.class.getClassLoader(), new Class<?>[] { Loud.class }, handler));`.replace('fails(() -> Proxy', 'try { Proxy').replace('handler));', 'handler); } catch (IllegalArgumentException e) { say("only interfaces"); }'), LABELS),
  java('angles and roots', `
    say(Math.toRadians(180) == Math.PI, Math.toDegrees(Math.PI), Math.round(Math.toDegrees(Math.atan2(1, 1))), Math.round(Math.sin(Math.toRadians(30)) * 1000), Math.round(Math.cos(Math.toRadians(60)) * 1000), Math.round(Math.tan(Math.toRadians(45)) * 1000));
    say(Math.cbrt(27), Math.asin(1) * 2 == Math.PI, Math.acos(1), Math.atan(0.0), Math.sin(0), Math.cos(0));
    say("while (x)".startsWith("while"), "a while".startsWith("while", 2), "a while".startsWith("a", 2), "abc".startsWith("", 3), "abc".startsWith("", 4), "abc".startsWith("a", -1), "abc".startsWith("abcd"));`),
  java('bytes, Base64 and signatures', `
    byte[] text = "Größe 12".getBytes(StandardCharsets.UTF_8);
    say(text.length, text[0], text[2], Arrays.toString(text), new String(text, StandardCharsets.UTF_8), "ab".getBytes().length, StandardCharsets.UTF_8);
    Base64.Encoder encoder = Base64.getUrlEncoder().withoutPadding();
    say(encoder.encodeToString(text), Base64.getEncoder().encodeToString(text), Base64.getUrlEncoder().encodeToString("??>>~~".getBytes()), Base64.getEncoder().encodeToString("??>>~~".getBytes()));
    say(new String(Base64.getUrlDecoder().decode("R3LDtsOfZSAxMg"), StandardCharsets.UTF_8), Base64.getDecoder().decode("YWI=").length, Base64.getDecoder().decode("YWI").length, Base64.getDecoder().decode("").length);
    fails(() -> Base64.getUrlDecoder().decode("a.b")); fails(() -> Base64.getUrlDecoder().decode("a+bc")); fails(() -> Base64.getDecoder().decode("a-bc")); fails(() -> Base64.getUrlDecoder().decode("a")); fails(() -> Base64.getUrlDecoder().decode("abcde")); fails(() -> Base64.getUrlDecoder().decode("ab c"));
    try {
      Mac mac = Mac.getInstance("HmacSHA256");
      try { mac.doFinal(text); } catch (IllegalStateException e) { say(e.getMessage()); }
      mac.init(new SecretKeySpec("secret".getBytes(), "HmacSHA256"));
      byte[] one = mac.doFinal(text);
      mac.update("Größe ".getBytes(StandardCharsets.UTF_8));
      byte[] two = mac.doFinal("12".getBytes());
      say(encoder.encodeToString(one), one.length, HexFormat.of().formatHex(two), MessageDigest.isEqual(one, two), MessageDigest.isEqual(one, text), Arrays.equals(one, two), one.equals(two));
      say(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text)), MessageDigest.getInstance("SHA-1").digest(text).length);
      Mac.getInstance("HmacNope");
    } catch (GeneralSecurityException e) { say(e.getClass().getSimpleName(), e.getMessage(), e); }
    fails(() -> new SecretKeySpec(new byte[0], "HmacSHA256"));
    try { MessageDigest.getInstance("nope"); } catch (NoSuchAlgorithmException e) { say(e.getMessage()); }`),

  java('queues and stacks', `
    Deque<String> stack = new ArrayDeque<>();
    stack.push("a"); stack.push("b"); stack.push("c");
    say(stack, stack.peek(), stack.pop(), stack, stack.size(), stack.contains("a"), stack.peekLast());
    for (String s : stack) say(s);
    Deque<Integer> line = new ArrayDeque<>(List.of(1, 2, 3));
    line.addLast(4); line.addFirst(0); line.offer(5); line.offerFirst(-1); line.offerLast(6); line.add(7);
    say(line, line.peekFirst(), line.peekLast(), line.pollFirst(), line.pollLast(), line.poll(), line, line.getFirst(), line.getLast(), line.removeFirst(), line.removeLast(), line);
    say(line.stream().mapToInt(Integer::intValue).sum(), line.remove(4), line.remove(99), line);
    line.removeIf(n -> n > 4); say(line);
    line.clear();
    say(line.isEmpty(), line.poll(), line.peek(), line.pollLast());
    fails(() -> line.pop()); fails(() -> line.removeLast()); fails(() -> line.getFirst()); fails(() -> line.push(null)); fails(() -> line.remove()); fails(() -> line.element());
    Queue<String> q = new LinkedList<>(); q.offer("x"); q.add("y"); q.add(null); say(q, q.remove(), q.peek(), q.size(), q.element());
    Queue<Integer> high = new PriorityQueue<>(Comparator.reverseOrder()); high.addAll(List.of(5, 3, 8, 1, 9, 2)); say(high, high.peek(), high.poll(), high.poll(), high, high.size());
    PriorityQueue<Integer> low = new PriorityQueue<>(List.of(5, 3, 8, 1, 9, 2)); say(low); StringBuilder all = new StringBuilder(); while (!low.isEmpty()) all.append(low.poll()).append(','); say(all);
    PriorityQueue<int[]> pairs = new PriorityQueue<>((a, b) -> a[1] - b[1]); pairs.add(new int[] {1, 30}); pairs.add(new int[] {2, 10}); pairs.offer(new int[] {3, 20}); say(pairs.poll()[0], pairs.poll()[0], pairs.poll()[0], pairs.poll());
    PriorityQueue<Integer> some = new PriorityQueue<>(); for (int i = 9; i > 0; i--) some.add(i); some.remove(4); some.remove(77); say(some, some.contains(4), some.contains(5));
    Stack<String> old = new Stack<>(); old.push("a"); old.push("b"); old.push("c"); say(old, old.peek(), old.pop(), old.empty(), old.isEmpty(), old.get(0), old.size(), old.search("a"));
    fails(() -> new Stack<String>().size()); fails(() -> { Stack<String> none = new Stack<>(); none.pop(); });
    Deque<String> linked = new LinkedList<>(); linked.addFirst("m"); linked.addLast("n"); linked.push("l"); say(linked, linked.pollLast(), linked.pop(), linked);
    Iterator<String> back = new ArrayDeque<>(List.of("p", "q", "r")).descendingIterator(); while (back.hasNext()) say(back.next());
    List<Integer> nums = new ArrayList<>(List.of(1, 2, 3, 4, 5, 6)); Iterator<Integer> it = nums.iterator(); while (it.hasNext()) if (it.next() % 2 == 0) it.remove(); say(nums, it.hasNext());
    fails(() -> nums.iterator().remove()); fails(() -> new ArrayList<Integer>().iterator().next());`),

  java('maps in all shapes', `
    Map<String, Integer> m = new LinkedHashMap<>(); m.put("a", 1); m.put("b", 2); m.put("c", 3);
    say(m.compute("a", (k, v) -> v == null ? 1 : v + 1), m.compute("z", (k, v) -> v == null ? 1 : v + 1), m.compute("b", (k, v) -> null), m);
    say(m.computeIfAbsent("y", k -> null), m.computeIfAbsent("y", String::length), m.computeIfPresent("y", (k, v) -> null), m.merge("c", 5, (x, y) -> null), m);
    say(m.replace("a", 9), m.replace("nope", 9), m.remove("a", 1), m.remove("a", 9), m);
    m.put("d", 4); m.put("e", 5); m.replaceAll((k, v) -> v * 10); say(m);
    say(m.values().removeIf(v -> v == 40), m, m.keySet().remove("e"), m, m.entrySet().removeIf(e -> e.getValue() == 10), m);
    m.put("p", 1); m.put("q", 2); m.put("r", 3); for (Map.Entry<String, Integer> e : m.entrySet()) e.setValue(e.getValue() + 100); say(m);
    m.values().remove(101); m.keySet().retainAll(Set.of("q", "r")); say(m, m.values(), m.keySet(), m.entrySet()); m.keySet().removeAll(List.of("q")); say(m); m.values().clear(); say(m, m.isEmpty());
    fails(() -> m.keySet().add("x"));
    Collection<Integer> live = m.values(); m.put("new", 7); say(live, live.size(), live.contains(7));
    TreeMap<Integer, String> t = new TreeMap<>(Map.of(10, "ten", 20, "twenty", 30, "thirty"));
    say(t.firstKey(), t.lastKey(), t.floorKey(25), t.ceilingKey(25), t.floorKey(5), t.ceilingKey(35), t.lowerKey(20), t.higherKey(20), t.firstEntry(), t.lastEntry().getValue(), t.floorEntry(29).getValue(), t.ceilingEntry(11), t.headMap(20), t.tailMap(20), t.headMap(20, true), t.descendingMap(), t.descendingKeySet());
    say(t.pollFirstEntry(), t, t.pollLastEntry().getKey(), t); fails(() -> new TreeMap<Integer, String>().firstKey()); say(new TreeMap<Integer, String>().firstEntry());
    TreeMap<String, Integer> longest = new TreeMap<>(Comparator.comparing(String::length).reversed()); longest.put("aa", 1); longest.put("bbbb", 2); longest.put("cc", 3); say(longest, longest.get("zz"), longest.containsKey("x"));
    TreeSet<Integer> s = new TreeSet<>(List.of(5, 1, 9)); say(s.first(), s.last(), s.floor(6), s.ceiling(6), s.lower(5), s.higher(5), s.floor(0), s.pollFirst(), s, s.descendingSet(), s.headSet(9), s.tailSet(9), s.headSet(9, true)); fails(() -> new TreeSet<Integer>().first());
    TreeSet<String> ignoring = new TreeSet<>(String.CASE_INSENSITIVE_ORDER); say(ignoring.add("Ann"), ignoring.add("ann"), ignoring.add("Bob"), ignoring, ignoring.contains("BOB"));
    Set<Integer> a = new LinkedHashSet<>(List.of(1, 2, 3, 4)); say(a.removeAll(List.of(1, 9)), a, a.retainAll(Set.of(2, 3)), a, a.removeIf(n -> n == 2), a, a.addAll(List.of(3)), a.addAll(List.of(3, 5)), a, a.containsAll(List.of(3, 5)));
    List<Integer> l = new ArrayList<>(List.of(1, 2, 2, 3)); say(l.removeAll(List.of(2)), l, l.retainAll(List.of(3)), l, l.contains(3)); l.addFirst(0); l.addLast(9); l.replaceAll(n -> n + 1); say(l, l.lastIndexOf(4), l.equals(List.of(1, 4, 10)), l.addAll(1, List.of(7, 8)), l);
    fails(() -> new ConcurrentHashMap<String, Integer>().put(null, 1)); fails(() -> new ConcurrentHashMap<String, Integer>().put("a", null)); say(new HashMap<String, Integer>().put(null, 1), new ConcurrentHashMap<>(Map.of("a", 1)).putIfAbsent("a", 2));
    fails(() -> Map.of("a", 1, "a", 2)); fails(() -> Set.of(1, 1)); fails(() -> List.of(1).add(2)); fails(() -> Collections.unmodifiableMap(new HashMap<>(Map.of("a", 1))).put("b", 2)); fails(() -> List.copyOf(l).remove(0));
    List<Integer> own = new ArrayList<>(List.of(1)); List<Integer> window = Collections.unmodifiableList(own); own.add(2); own.removeIf(n -> n == 1); say(window, Collections.nCopies(3, "x"), Collections.frequency(List.of(1, 2, 1), 1), Collections.emptyMap(), Collections.max(List.of(1, 5, 2), Comparator.reverseOrder())); fails(() -> window.add(3));`),

  java('a cache that forgets the oldest', `
    Recent<String, Integer> r = new Recent<>(2); r.put("a", 1); r.put("b", 2); r.get("a"); r.put("c", 3); say(r, r.size(), r.get("b"), r.containsKey("a"));
    Map<String, Integer> small = new LinkedHashMap<>(16, 0.75f, true) { @Override protected boolean removeEldestEntry(Map.Entry<String, Integer> eldest) { return size() > 3; } };
    small.put("x", 1); small.put("y", 2); small.put("z", 3); small.get("x"); small.getOrDefault("y", 0); small.put("w", 4); say(small, small.keySet().iterator().next());
    LinkedHashMap<String, Integer> touched = new LinkedHashMap<>(16, 0.75f, true); touched.put("a", 1); touched.put("b", 2); touched.put("a", 3); touched.putIfAbsent("b", 9); touched.containsKey("a"); say(touched);`,
  `class Recent<K, V> extends LinkedHashMap<K, V> { private final int most; Recent(int most) { super(16, 0.75f, true); this.most = most; } @Override protected boolean removeEldestEntry(Map.Entry<K, V> eldest) { return size() > most; } }`),

  java('the order of a HashMap', `
    Map<String, Integer> m = new HashMap<>(); for (String w : "platform train ticket seat carriage engine signal bridge tunnel station guard driver whistle track sleeper".split(" ")) m.put(w, w.length()); say(m); say(m.keySet()); say(m.values());
    Set<String> names = new HashSet<>(List.of("Ann", "Ben", "Cleo", "Dan", "Eva", "Finn", "Gus", "Hana")); say(names); names.remove("Cleo"); names.add("Zoe"); names.add("Cleo"); say(names);
    Set<Integer> n = new HashSet<>(); for (int i = 0; i < 20; i++) n.add(i * 37 % 101); say(n); Map<Integer, String> neg = new HashMap<>(); for (int i = -5; i < 5; i++) neg.put(i * 1000, "v" + i); say(neg);
    record Seat(int row, char letter) {} Set<Seat> seats = new HashSet<>(); for (int i = 1; i < 6; i++) for (char c = 'A'; c < 'D'; c++) seats.add(new Seat(i, c)); say(seats);
    say("train".hashCode(), "".hashCode(), Integer.valueOf(7).hashCode(), Long.valueOf(5_000_000_000L).hashCode(), Boolean.TRUE.hashCode(), new Seat(1, 'A').hashCode(), List.of(1, 2).hashCode(), Objects.hash("a", 1, null), Double.valueOf(1.5).hashCode(), Set.of(1, 2).hashCode(), Map.of("a", 1).hashCode(), Character.valueOf('x').hashCode());
    say(Stream.of("one", "two", "three", "four", "five", "six").collect(Collectors.groupingBy(String::length))); say(Stream.of("one", "two", "three", "four", "five", "six").collect(Collectors.toMap(x -> x, String::length))); say(Stream.of("one", "two", "three", "four", "five", "six").collect(Collectors.toSet()));
    Map<String, Integer> c = new ConcurrentHashMap<>(); for (String w : "delta echo alpha bravo charlie foxtrot golf hotel".split(" ")) c.put(w, 1); say(c); say(new HashMap<>(c).keySet(), new HashMap<>(Map.of("k", 1)));`),

  java('classes made on the spot', `
    int extra = 5; List<String> log = new ArrayList<>();
    Price p = new Price() { private int calls = 0; public int of(int n) { calls++; log.add("call " + calls); return n * 2 + extra; } };
    say(p.of(1), p.of(2), log, p.twice(3));
    Shape s = new Shape("tile") { double area() { return 4; } @Override String label() { return "my " + super.label(); } }; say(s.label(), s.area(), s);
    Runnable r = new Runnable() { @Override public void run() { log.add("ran " + extra); } }; r.run(); say(log.get(log.size() - 1));
    List<String> words = new ArrayList<>(List.of("ccc", "a", "bb")); words.sort(new Comparator<String>() { @Override public int compare(String x, String y) { return x.length() - y.length(); } }); say(words);
    Comparator<String> byLength = new Comparator<>() { public int compare(String x, String y) { return Integer.compare(x.length(), y.length()); } }; words.sort(byLength.reversed()); say(words);
    Iterator<Integer> three = new Iterator<>() { int at = 0; public boolean hasNext() { return at < 3; } public Integer next() { return at++; } }; int sum = 0; while (three.hasNext()) sum += three.next(); say(sum);
    say(Helpers.maker("x").get(), Helpers.maker("y").get(), Helpers.hello(3)); say(new Counter().up().up().count, new Tree().add(3).add(1).add(2).sorted()); Object plain = new Object() { @Override public String toString() { return "plain " + extra; } }; say(plain);
    Outer o = new Outer("out"); say(o.inner().name(), o.inner().both(), o.count()); int hidden = 1; Price q = new Price() { int hidden = 7; public int of(int n) { int extra = 100; return n + hidden + extra; } }; say(q.of(1), hidden);`,
  `interface Price { int of(int n); default int twice(int n) { return of(n) * 2; } }
class Helpers { static Supplier<String> maker(String x) { return new Supplier<>() { @Override public String get() { return "made " + x; } }; }
  static String hello(int n) { record Pair(int a, int b) { int sum() { return a + b; } } class Loud { String say() { return "hello " + n + new Pair(n, 1).sum(); } } return n == 0 ? "" : new Loud().say() + hello(n - 1); } }
abstract class Shape { private final String name; Shape(String name) { this.name = name; } abstract double area(); String label() { return name + " " + area(); } @Override public String toString() { return "Shape " + label(); } }
class Counter { int count; Counter up() { class Step { void go() { count++; } } new Step().go(); return this; } }
class Tree { private Node root; private int size; private class Node { int value; Node left, right; Node(int value) { this.value = value; size++; } void walk(List<Integer> to) { if (left != null) left.walk(to); to.add(value); if (right != null) right.walk(to); } }
  Tree add(int v) { if (root == null) { root = new Node(v); return this; } Node at = root; while (true) { if (v < at.value) { if (at.left == null) { at.left = new Node(v); break; } at = at.left; } else { if (at.right == null) { at.right = new Node(v); break; } at = at.right; } } return this; }
  String sorted() { List<Integer> all = new ArrayList<>(); if (root != null) root.walk(all); return all + " of " + size; } }
class Outer { private final String name; private int made; Outer(String name) { this.name = name; } class Inner { private final String name = "in"; Inner() { made++; } String name() { return name; } String both() { return name + Outer.this.name + shout(); } } private String shout() { return "!" + name; } Inner inner() { return new Inner(); } int count() { return made; } }`),

  java('families of classes', `
    Vehicle bus = new Bus(40); Vehicle tram = new Tram(3); say(bus, tram, bus.describe(), tram.describe(), tram.wheels(), Vehicle.made(), bus instanceof Bus, tram instanceof Vehicle);
    say(new Loud().greet(), new Quiet().greet(), Greeter.polite().greet(), Greeter.WORD); say(new Child().text(), new Child("own").text(), new Child().where());
    Ticket cheap = Ticket.of("Calder").seat(4).window().build(); say(cheap.text(), Ticket.of("Westry").build().text());
    say(Op.PLUS.apply(3, 4), Op.TIMES.apply(3, 4), Op.valueOf("PLUS"), Op.values().length, Op.TIMES.sign(), Op.PLUS.compareTo(Op.TIMES), Op.PLUS.name(), Op.TIMES.ordinal()); fails(() -> Op.valueOf("MINUS"));
    say(Level.HIGH.price(), Level.LOW.next(), Level.HIGH.next(), Arrays.toString(Level.values())); Map<Level, Integer> count = new EnumMap<>(Level.class); count.put(Level.HIGH, 1); count.put(Level.LOW, 2); say(count, EnumSet.of(Level.HIGH, Level.LOW), EnumSet.noneOf(Level.class), EnumSet.allOf(Level.class));
    Pair<String, Integer> pair = new Pair<>("a", 1); say(pair, pair.swap(), pair.first().length(), Pair.twice("z")); say(Money.of(450).plus(Money.of(50)), Money.of(1).equals(Money.of(1)), Money.of(5).compareTo(Money.of(3)), new TreeSet<>(List.of(Money.of(9), Money.of(2)))); fails(() -> Money.of(-1));
    say(One.get() == One.get(), Numbers.TABLE, Numbers.next(), Numbers.next(), new Numbers().id, new Numbers().id); Base b = new Late(); say(b.seen);`,
  `abstract class Vehicle { private static int made = 0; protected final int seats; Vehicle(int seats) { this.seats = seats; made++; } abstract int wheels(); String describe() { return getClass().getSimpleName() + " with " + seats + " seats on " + wheels() + " wheels"; } static int made() { return made; } @Override public String toString() { return "V" + seats; } }
class Bus extends Vehicle { Bus(int seats) { super(seats); } int wheels() { return 6; } }
class Tram extends Vehicle { private final int cars; Tram(int cars) { super(cars * 50); this.cars = cars; } int wheels() { return cars * 8; } @Override String describe() { return "A tram. " + super.describe(); } }
interface Greeter { String WORD = "hi"; String name(); default String greet() { return WORD + " " + polish(name()); } private String polish(String s) { return s.trim(); } static Greeter polite() { return () -> " sir "; } }
class Quiet implements Greeter { public String name() { return "you"; } }
class Loud implements Greeter { public String name() { return "ALL"; } @Override public String greet() { return Greeter.super.greet() + "!"; } }
class Parent { protected String word; Parent() { this("none"); } Parent(String word) { this.word = word; } String text() { return "parent " + word; } private String secret() { return "p"; } String where() { return secret(); } }
class Child extends Parent { Child() { } Child(String word) { super(word); } @Override String text() { return "child of " + super.text(); } private String secret() { return "c"; } }
class Ticket { private final String to; private final int seat; private final boolean window; private Ticket(Builder b) { to = b.to; seat = b.seat; window = b.window; } String text() { return to + "/" + seat + "/" + window; } static Builder of(String to) { return new Builder(to); }
  static class Builder { private final String to; private int seat = 1; private boolean window; private Builder(String to) { this.to = to; } Builder seat(int n) { seat = n; return this; } Builder window() { window = true; return this; } Ticket build() { return new Ticket(this); } } }
enum Op { PLUS("+") { int apply(int a, int b) { return a + b; } }, TIMES("*") { int apply(int a, int b) { return a * b; } }; private final String sign; Op(String sign) { this.sign = sign; } String sign() { return sign; } abstract int apply(int a, int b); }
enum Level { LOW(100), HIGH(250) { @Override Level next() { return LOW; } }; private final int price; Level(int price) { this.price = price; } int price() { return price; } Level next() { return HIGH; } }
record Pair<A, B>(A first, B second) { Pair<B, A> swap() { return new Pair<>(second, first); } static <T> Pair<T, T> twice(T t) { return new Pair<>(t, t); } }
record Money(long cents) implements Comparable<Money> { Money { if (cents < 0) throw new IllegalArgumentException("Money can't be negative: " + cents); } static Money of(long cents) { return new Money(cents); } Money plus(Money other) { return new Money(cents + other.cents); } public int compareTo(Money other) { return Long.compare(cents, other.cents); } @Override public String toString() { return "€" + cents / 100 + "." + String.format("%02d", cents % 100); } }
class One { private static final One ONLY = new One(); private One() { } static One get() { return ONLY; } }
class Numbers { static final Map<String, Integer> TABLE = new LinkedHashMap<>(); private static int last; final int id; static { TABLE.put("one", 1); TABLE.put("two", 2); last = 10; } { id = next() * 2; } static int next() { return ++last; } }
class Base { String seen; Base() { seen = "saw " + value(); } String value() { return "base"; } } class Late extends Base { private String set = "late"; @Override String value() { return set; } }`),

  java('patterns in switch', `
    for (Shape s : List.of(new Circle(2), new Box(3, 4), new Dot())) say(Areas.of(s), Areas.name(s));
    for (Object o : Arrays.asList(1, 200, "text", "", 2.5, List.of(1, 2), null, 'c', new int[] {1, 2}, new Box(1, 1))) say(Areas.what(o));
    say(Areas.days(Month.FEB), Areas.days(Month.JAN), Areas.old(2), Areas.old(1)); Object o = new Box(5, 6); if (o instanceof Box(double w, double h) && w < h) say("wide", w, h); if (!(o instanceof Box b)) return out; say(b.w());
    if (o instanceof Box(var w, var h)) say(w + h); say(Areas.nested(new Pair(new Circle(1), new Dot())), Areas.nested(new Pair(new Dot(), new Dot()))); try { Areas.strict(null); } catch (NullPointerException e) { say("no month"); }
    String cmd = "stop"; switch (cmd) { case "go" -> say("going"); case "stop", "halt" -> { say("stopping"); say("stopped"); } default -> say("what?"); } int n = 3; switch (n) { case 1: say("one"); case 3: say("three"); case 4: say("four"); break; default: say("many"); }`,
  `sealed interface Shape permits Circle, Box, Dot {} record Circle(double r) implements Shape {} record Box(double w, double h) implements Shape {} final class Dot implements Shape {} record Pair(Shape a, Shape b) {} enum Month { JAN, FEB, MAR }
class Areas {
  static double of(Shape s) { return switch (s) { case Circle c -> c.r() * c.r() * 3; case Box(double w, double h) -> w * h; case Dot d -> 0; }; }
  static String name(Shape s) { return switch (s) { case Circle c when c.r() > 1 -> "big circle"; case Circle c -> "circle"; case Box b when b.w() == b.h() -> "square"; case Box b -> "box"; case Dot d -> "dot"; }; }
  static String what(Object o) { return switch (o) { case null -> "nothing"; case Integer i when i > 100 -> "big " + i; case Integer i -> "int " + i; case String s when s.isEmpty() -> "empty"; case String s -> "text " + s.length(); case Double d -> "double " + d; case List<?> l -> "list of " + l.size(); case Character c -> "char " + c; case Box(var w, var h) -> "box " + w; default -> "something else"; }; }
  static int days(Month m) { return switch (m) { case FEB -> 28; case JAN, MAR -> 31; }; }
  static String old(int n) { String s = "?"; switch (n) { case 1: s = "one"; break; case 2: s = "two"; break; } return s; }
  static String nested(Pair p) { return switch (p) { case Pair(Circle(double r), Shape b) -> "circle " + r + " first"; case Pair(Shape a, Shape b) -> "other"; }; }
  static String strict(Month m) { return switch (m) { case JAN -> "j"; default -> "d"; }; }
}`),

  java('numbers in other systems', `
    say(0xFF, 0x7fff_ffff, 0xFFFFFFFF, 0xffL, 0x7FFFFFFFFFL, 0b1010, 0B11, 0b1111_0000, 1_000_000, 0x10 + 1, -0x1F); int mask = 0xF0; mask |= 0b1; say(mask, mask & 0xF, mask ^ 0xFF, 0xA5 >> 4, 1 << 0x4);
    say(Integer.toHexString(255), Integer.toBinaryString(10), Integer.parseInt("ff", 16), Integer.parseInt("1010", 2), Long.toString(255, 36), Integer.toString(35, 36), Long.parseLong("-Zz", 36), Integer.valueOf("77", 8), Integer.toHexString(-1), Long.toHexString(-1L), Integer.toOctalString(64), Long.toBinaryString(5L));
    fails(() -> Integer.parseInt("12", 2)); fails(() -> Integer.parseInt("80000000", 16)); fails(() -> Integer.parseInt("2147483648")); fails(() -> Integer.parseInt("99999999999")); fails(() -> Integer.parseInt("9x")); fails(() -> Integer.parseInt("", 16)); fails(() -> Integer.parseInt("-", 16)); say(Integer.parseInt("-2147483648"), Integer.parseInt("7fffffff", 16));
    Shelf shelf = new Shelf(); shelf.put("a", 3); shelf.put("b", 1); shelf.put("a", 2); say(shelf.sum(), shelf.names(), new Shelf.Entry(4).twice());`,
  `class Shelf { static class Entry { int n; Entry(int n) { this.n = n; } int twice() { return n * 2; } } private final Map<String, Entry> all = new TreeMap<>(); void put(String name, int n) { all.computeIfAbsent(name, k -> new Entry(0)).n += n; }
  int sum() { int sum = 0; for (Entry e : all.values()) sum += e.n; return sum; } List<String> names() { List<String> names = new ArrayList<>(); for (Map.Entry<String, Entry> e : all.entrySet()) names.add(e.getKey() + e.getValue().n); return names; } }`),

  java('locks and atomics', `
    Account a = new Account(100); a.add(5); a.take(50); say(a.balance(), a.tryTake(500), a.tryTake(5), a.balance()); fails(() -> a.take(1000)); say(a.balance(), a.locked());
    AtomicBoolean open = new AtomicBoolean(true); say(open.compareAndSet(true, false), open.compareAndSet(true, false), open.get(), open.getAndSet(true), open);
    AtomicReference<String> name = new AtomicReference<>("a"); say(name.updateAndGet(x -> x + "b"), name.getAndUpdate(x -> x + "c"), name.get(), name.compareAndSet("zz", "y"), name.getAndSet("q"), name, name.accumulateAndGet("r", String::concat));
    AtomicInteger n = new AtomicInteger(3); say(n.updateAndGet(x -> x * 2), n.getAndUpdate(x -> x + 1), n.compareAndSet(7, 1), n.accumulateAndGet(4, Math::max), n.getAndSet(8), n.incrementAndGet(), n.addAndGet(2), n.getAndDecrement(), n, n.intValue());
    AtomicLong big = new AtomicLong(); say(big.incrementAndGet(), big.getAndAdd(5), big.get()); LongAdder adder = new LongAdder(); adder.increment(); adder.add(4); say(adder.sum(), adder);
    ReentrantLock lock = new ReentrantLock(); lock.lock(); lock.lock(); say(lock.isLocked(), lock.isHeldByCurrentThread(), lock.getHoldCount(), lock.tryLock()); lock.unlock(); lock.unlock(); lock.unlock(); say(lock.isLocked()); fails(() -> lock.unlock());
    ReadWriteLock both = new ReentrantReadWriteLock(); both.readLock().lock(); both.readLock().unlock(); both.writeLock().lock(); try { say("written"); } finally { both.writeLock().unlock(); }
    ConcurrentHashMap<String, Integer> seats = new ConcurrentHashMap<>(); say(seats.putIfAbsent("A1", 1), seats.putIfAbsent("A1", 2), seats.computeIfAbsent("A2", k -> 3), seats.compute("A2", (k, v) -> v + 1), seats.merge("A3", 1, Integer::sum), seats.replace("A1", 1, 5), seats.replace("A1", 1, 6), seats.remove("A1", 6), seats.get("A1"));
    Set<String> taken = ConcurrentHashMap.newKeySet(); say(taken.add("A1"), taken.add("A1"), taken.add("B2"), taken.contains("A1"), taken.remove("A1"), taken, taken.size()); fails(() -> taken.add(null)); for (String s : taken) taken.add("C3"); say(taken);
    Semaphore places = new Semaphore(2); say(places.tryAcquire(), places.tryAcquire(), places.tryAcquire(), places.availablePermits()); places.release(); places.release(2); say(places.availablePermits(), places.tryAcquire(4), places.tryAcquire(3), places.drainPermits()); places.release(5); places.acquireUninterruptibly(2); say(places.drainPermits(), places.availablePermits(), new Semaphore(-1, true).tryAcquire()); fails(() -> places.release(-1)); fails(() -> places.tryAcquire(-1));
    try { places.release(); places.acquire(); say("got it"); } catch (InterruptedException e) { say("never"); }
    try { Semaphore two = new Semaphore(2); say(two.tryAcquire(1, TimeUnit.SECONDS), two.tryAcquire(2, 5, TimeUnit.MILLISECONDS), two.availablePermits(), lock.tryLock(1, TimeUnit.SECONDS), lock.isLocked()); lock.unlock(); two.drainPermits(); long before = System.nanoTime(); say(two.tryAcquire(200, TimeUnit.MILLISECONDS)); long took = (System.nanoTime() - before) / 1_000_000; say(took >= 195 && took < 600); } catch (InterruptedException e) { say("never"); }
    Object key = new Object(); synchronized (key) { say("in"); synchronized (this) { say("both"); } } say(Early.leave(1), Early.leave(2)); CopyOnWriteArrayList<Integer> list = new CopyOnWriteArrayList<>(List.of(1, 2, 3)); for (int x : list) list.remove(Integer.valueOf(x)); say(list, list.addIfAbsent(4), list.addIfAbsent(4));`,
  `class Account { private long cents; private final Lock lock = new ReentrantLock(); Account(long cents) { this.cents = cents; } void add(long c) { lock.lock(); try { cents += c; } finally { lock.unlock(); } } synchronized void take(long c) { lock.lock(); try { if (c > cents) throw new IllegalStateException("Only " + cents); cents -= c; } finally { lock.unlock(); } }
  boolean tryTake(long c) { if (!lock.tryLock()) return false; try { if (c > cents) return false; cents -= c; return true; } finally { lock.unlock(); } } long balance() { synchronized (this) { return cents; } } boolean locked() { return ((ReentrantLock) lock).isLocked(); } }
class Early { private static final Object KEY = new Object(); static String leave(int n) { synchronized (KEY) { if (n == 1) return "early"; } return "late"; } static synchronized int count() { return 1; } }`),

  java('both ends of a linked map and set', `
    LinkedHashMap<String, Integer> m = new LinkedHashMap<>(); say(m.firstEntry(), m.pollFirstEntry(), m.pollLastEntry()); m.put("a", 1); m.put("b", 2); m.put("c", 3); m.put("d", 4);
    say(m.firstEntry(), m.lastEntry().getKey(), m.pollFirstEntry().getValue(), m.pollLastEntry(), m); say(m.putFirst("z", 9), m.putFirst("c", 30), m.putLast("z", 90), m); m.put("z", 5); say(m, m.size());
    LinkedHashMap<String, Integer> recent = new LinkedHashMap<>(16, 0.75f, true); recent.put("a", 1); recent.put("b", 2); recent.put("c", 3); recent.get("a"); say(recent, recent.pollFirstEntry(), recent); recent.getOrDefault("c", 0); recent.putIfAbsent("a", 7); say(recent);
    LinkedHashSet<Integer> s = new LinkedHashSet<>(List.of(3, 1, 2)); say(s.getFirst(), s.getLast(), s.removeFirst(), s.removeLast(), s); s.addFirst(7); s.addLast(1); s.addFirst(9); s.addFirst(7); say(s); fails(() -> new LinkedHashSet<String>().getFirst()); fails(() -> new LinkedHashSet<String>().removeLast());`),

  java('changed while being read', `
    fails(() -> { List<Integer> l = new ArrayList<>(List.of(1, 2, 3, 4)); for (int x : l) if (x == 1) l.remove(Integer.valueOf(x)); }); fails(() -> { List<Integer> l = new ArrayList<>(List.of(1, 2, 3, 4)); for (int x : l) if (x == 3) l.remove(Integer.valueOf(x)); say(l); }); fails(() -> { List<Integer> l = new ArrayList<>(List.of(1, 2, 3, 4)); for (int x : l) if (x == 4) l.remove(Integer.valueOf(x)); });
    fails(() -> { List<Integer> l = new ArrayList<>(List.of(1, 2)); for (int x : l) if (x == 1) l.add(9); }); fails(() -> { List<Integer> l = new ArrayList<>(List.of(1, 2)); for (int x : l) l.set(0, x * 10); say(l); }); fails(() -> { List<Integer> l = new ArrayList<>(List.of(1, 2)); l.forEach(x -> l.add(x)); });
    fails(() -> { Map<String, Integer> m = new LinkedHashMap<>(); m.put("a", 1); m.put("b", 2); m.put("c", 3); for (String k : m.keySet()) if (k.equals("a")) m.remove(k); }); fails(() -> { Map<String, Integer> m = new LinkedHashMap<>(); m.put("a", 1); m.put("b", 2); for (String k : m.keySet()) if (k.equals("b")) m.remove(k); say(m); });
    fails(() -> { Map<String, Integer> m = new LinkedHashMap<>(); m.put("a", 1); m.put("b", 2); for (String k : m.keySet()) m.put(k, 5); say(m); }); fails(() -> { Map<String, Integer> m = new TreeMap<>(Map.of("a", 1, "b", 2)); for (int v : m.values()) m.put("c", v); }); fails(() -> { Set<Integer> s = new LinkedHashSet<>(List.of(1, 2, 3)); for (int x : s) s.add(x + 10); }); fails(() -> { Deque<Integer> d = new ArrayDeque<>(List.of(1, 2, 3)); for (int x : d) if (x == 1) d.addLast(9); });
    fails(() -> { Map<String, Integer> m = new ConcurrentHashMap<>(Map.of("a", 1, "b", 2)); for (String k : m.keySet()) m.remove(k); say(m); }); fails(() -> { List<Integer> l = new LinkedList<>(List.of(1, 2, 3)); for (int x : l) if (x == 1) l.remove(0); }); fails(() -> { List<Integer> l = new ArrayList<>(List.of(3, 1, 2)); for (int x : new ArrayList<>(l)) l.remove(Integer.valueOf(x)); say(l); });
    fails(() -> { List<Integer> l = new ArrayList<>(List.of(1, 2, 3)); List<Integer> part = l.subList(1, 3); part.set(0, 20); part.remove(1); say(l, part); l.subList(0, 1).clear(); say(l); }); fails(() -> { Map<String, Integer> m = new HashMap<>(); m.computeIfAbsent("a", k -> { m.put("b", 1); return 2; }); });`),

  java('exceptions', `
    try { Desk.sell(0); } catch (SoldOut e) { say(e.getMessage(), e.left(), e.getClass().getSimpleName(), e.getCause()); } try { Desk.sell(-1); } catch (SoldOut | IllegalArgumentException e) { say(e.getMessage()); }
    say(Desk.order(), Desk.wrap(), Desk.last()); try { Desk.strict(true); } catch (Exception e) { say(e, e instanceof RuntimeException); } finally { say("always"); } fails(() -> { throw new IllegalStateException("a", new RuntimeException("b")); }); fails(() -> { throw new UnsupportedOperationException(); });
    fails(() -> List.of(1, 2, 3).get(3)); fails(() -> List.of().get(0)); fails(() -> List.of(1).get(2)); fails(() -> new LinkedList<>(List.of(1)).get(4)); fails(() -> new ArrayList<>(List.of(1)).add(5, 2)); fails(() -> new ArrayList<>().remove(0)); fails(() -> new CopyOnWriteArrayList<>(List.of(1)).get(1)); fails(() -> new Stack<Integer>().get(0));
    fails(() -> Collections.unmodifiableList(new ArrayList<>(List.of(1))).get(1)); fails(() -> Stream.of(1, 2).toList().get(2)); fails(() -> new ArrayList<>(List.of(1, 2)).set(2, 1)); fails(() -> Arrays.asList(1, 2).get(2)); fails(() -> new ArrayList<>(List.of(1, 2)).subList(0, 3)); fails(() -> new ArrayDeque<Integer>().pop()); fails(() -> new ArrayList<Integer>().getFirst()); fails(() -> new PriorityQueue<Integer>().remove()); fails(() -> List.of(1).add(2)); fails(() -> List.of(1, 1).iterator().remove());
    fails(() -> { throw new NoStock(3); }); try { Object o = "text"; Integer i = (Integer) o; } catch (ClassCastException e) { say("wrong class"); } fails(() -> Objects.requireNonNull(null, "name")); fails(() -> Objects.requireNonNull(null)); fails(() -> { int[] a = new int[2]; a[2] = 1; }); fails(() -> List.of(1).get(3)); fails(() -> Integer.parseInt("x1")); fails(() -> Optional.empty().orElseThrow()); fails(() -> { int z = 0; say(1 / z); });`,
  `class SoldOut extends Exception { private final int left; SoldOut(String message, int left) { super(message); this.left = left; } int left() { return left; } }
class NoStock extends RuntimeException { NoStock(int wanted) { super("No stock for " + wanted); } }
class Desk { static void sell(int n) throws SoldOut { if (n < 0) throw new IllegalArgumentException("Bad " + n); throw new SoldOut("Sold out", n); }
  static String order() { StringBuilder s = new StringBuilder(); try { s.append("try "); sell(1); s.append("never "); } catch (SoldOut e) { s.append("catch "); } finally { s.append("finally"); } return s.toString(); }
  static String wrap() { try { try { sell(1); } catch (SoldOut e) { throw new IllegalStateException("wrapped", e); } } catch (IllegalStateException e) { return e.getMessage() + " " + e.getCause().getMessage(); } return "none"; }
  static int last() { for (int i = 0; ; i++) { try { if (i == 2) return i; } finally { if (i == 2) i = 10; } } } static void strict(boolean bad) throws Exception { if (bad) throw new Exception("strict"); } }`),

  java('text, numbers and arrays', `
    boolean[][] seats = new boolean[3][4]; seats[1][2] = true; int free = 0; for (boolean[] row : seats) for (boolean s : row) if (!s) free++; say(free, seats.length, seats[0].length); int[][] tri = new int[3][]; tri[0] = new int[] {1}; say(tri[0][0], tri[1] == null, Arrays.toString(new int[][] {{1, 2}, {3}}[0])); String[] names = new String[2]; say(names[0], Arrays.toString(names)); char[][] grid = {{'a', 'b'}, {'c', 'd'}}; say(grid[1][0]);
    int[] n = {5, 3, 9}; Arrays.sort(n); say(Arrays.toString(n), Arrays.stream(n).sum(), Arrays.equals(n, new int[] {3, 5, 9}), Arrays.asList(1, 2)); int[] copy = n.clone(); copy[0] = 0; int[] more = Arrays.copyOf(n, 5); say(n[0], copy[0], Arrays.toString(more)); Arrays.fill(more, 7); say(Arrays.toString(more), Arrays.toString(Arrays.copyOfRange(n, 1, 3)));
    outer: for (int i = 0; i < 3; i++) { for (int j = 0; j < 3; j++) { if (j == 2) continue outer; if (i == 2) break outer; say(i, j); } }
    say(Math.floorMod(-7, 3), Math.floorDiv(-7, 2), Math.ceilDiv(7, 2), Math.clamp(15, 0, 10), Math.abs(-3), Math.signum(-2.0), -7 / 2, 7 >> 1, 1 << 10, -16 >>> 28, 5 & 3, 5 | 3, 5 ^ 3, ~5); int big = Integer.MAX_VALUE; big++; say(big, Long.MAX_VALUE > big, 1_000_000 * 1_000_000, 1_000_000L * 1_000_000, (int) 3_000_000_000L, (byte) 200, (char) ('a' + 1), 'a' + 1, (int) 'a'); fails(() -> Math.addExact(Integer.MAX_VALUE, 1)); fails(() -> Math.toIntExact(3_000_000_000L));
    StringBuilder b = new StringBuilder("abc"); b.append(1).append('x').append(2.0).append(true).insert(0, ">").setCharAt(1, 'A'); b.deleteCharAt(b.length() - 1); say(b, b.indexOf("c"), b.charAt(2), b.reverse(), b.length()); b.setLength(3); say(b, b.isEmpty()); b.replace(0, 1, "__").delete(2, 3); say(b);
    say(String.format("%-6s|%6.2f|%03d|%s|%,d|%x|%5s|%c|%b|%%|%+d", "ab", 3.14159, 7, List.of(1), 1234567, 255, "r", 'c', true, 5), "a,b,,c".split(",").length, "a,b,,".split(",").length, "a,b,,".split(",", -1).length, "a,b,,".split(",", 3).length, "Hello".chars().filter(c -> c == 'l').count(), "b".compareTo("a"), "apple".compareTo("apricot"), "Ann".compareToIgnoreCase("ann"), new String("x").equals("x"), "a-b-c".lastIndexOf("-"), " x ".strip(), "abc".contains("bc"), String.valueOf(new char[] {'o', 'k'}), "x".isBlank(), "ab".toCharArray().length, "%d/%d".formatted(1, 2), "a\\tb".length(), "Zed".indexOf('d'), "aXbX".replaceFirst("X", "-"));
    say(Character.isLetterOrDigit('_'), Character.toUpperCase('q'), Character.getNumericValue('7'), Character.isWhitespace(' '), Integer.toBinaryString(10), Integer.toHexString(255), Integer.signum(-4), Integer.MIN_VALUE, Long.parseLong("12"), Double.compare(1.0, 2.0), Integer.compare(3, 2), Integer.valueOf(1000).equals(1000), 0.1 + 0.2, 1.0f, 100.0, 1.0E10, 0.00001, 5 / 2.0, (double) 1 / 3, 10 % 4.5, 1.5f + 1);
    say(Stream.iterate(1, x -> x < 50, x -> x * 3).toList(), Stream.iterate(1, x -> x * 2).limit(5).toList(), IntStream.iterate(1, x -> x + 1).takeWhile(x -> x < 4).boxed().toList(), Stream.of(1, 2, 3, 4).dropWhile(x -> x < 3).toList(), Stream.generate(() -> "z").limit(2).toList(), Stream.of(1, 2, 3).collect(Collectors.toCollection(ArrayDeque::new)), IntStream.rangeClosed(1, 4).mapToObj(i -> "r" + i).collect(Collectors.joining("")), Stream.of(3, 1, 2).sorted(Collections.reverseOrder()).toList(), IntStream.of(3, 1, 2).max().getAsInt(), Stream.concat(Stream.of(1), Stream.of(2)).toList(), Stream.of("a", "b").collect(Collectors.collectingAndThen(Collectors.toList(), List::size)), IntStream.range(0, 3).summaryStatistics().getMax(), Stream.of(5, 6).mapToInt(x -> x).average().getAsDouble(), Stream.of(1, 2, 3, 4).reduce(0, Integer::sum));`),

  java('things that can be walked through', `
    Playlist p = new Playlist("a", "b", "c"); for (String s : p) say(s); p.forEach(s -> say("each " + s)); Iterator<String> it = p.iterator(); it.next(); say(it.next(), it.hasNext()); Ring<Integer> ring = new Ring<>(3); for (int i = 1; i < 6; i++) ring.add(i); int sum = 0; for (int x : ring) sum += x; say(sum, ring.size()); Function<Integer, Integer> plus = x -> x + 1, twice = x -> x * 2; say(plus.andThen(twice).apply(3), plus.compose(twice).apply(3), Function.<Integer>identity().apply(9)); Predicate<String> none = String::isEmpty; say(none.negate().test("a"), none.or(s -> s.length() > 3).test("four"), Predicate.not(none).test(""), Predicate.isEqual("a").test("a"));
    BiFunction<Integer, Integer, Integer> add = Integer::sum; Supplier<List<String>> make = ArrayList::new; UnaryOperator<String> up = String::toUpperCase; BinaryOperator<Integer> most = BinaryOperator.maxBy(Comparator.naturalOrder()); say(add.apply(1, 2), make.get(), up.apply("x"), most.apply(3, 9)); Three<Integer, Integer, Integer, Integer> t = (a, b, c) -> a * b + c; say(t.apply(2, 3, 4)); BooleanSupplier yes = () -> true; IntPredicate even = i -> i % 2 == 0; IntFunction<String> star = "*"::repeat; ToIntFunction<String> len = String::length; IntBinaryOperator mul = (a, b) -> a * b; Consumer<String> one = s -> say("one " + s); one.andThen(s -> say("two " + s)).accept("q"); say(yes.getAsBoolean(), even.test(4), star.apply(3), len.applyAsInt("four"), mul.applyAsInt(6, 7));
    List<Player> players = new ArrayList<>(List.of(new Player("Cy", 3), new Player("Al", 7), new Player("Bo", 3))); players.sort(Comparator.comparingInt(Player::points).reversed().thenComparing(Player::name)); say(players); Collections.sort(players); say(players.get(0).name(), Collections.min(players).name(), players.stream().max(Comparator.naturalOrder()).get().name()); players.sort(null); say(players.get(2)); say(players.stream().sorted(Comparator.comparing(Player::name, Comparator.nullsLast(Comparator.reverseOrder()))).map(Player::name).toList(), players.stream().collect(Collectors.partitioningBy(x -> x.points() > 3, Collectors.counting())), players.stream().collect(Collectors.groupingBy(Player::points, TreeMap::new, Collectors.mapping(Player::name, Collectors.joining("+")))));`,
  `class Playlist implements Iterable<String> { private final List<String> songs; Playlist(String... songs) { this.songs = List.of(songs); } @Override public Iterator<String> iterator() { return songs.iterator(); } }
class Ring<T> implements Iterable<T> { private final Object[] items; private int next, count; Ring(int size) { items = new Object[size]; } void add(T t) { items[next] = t; next = (next + 1) % items.length; count = Math.min(count + 1, items.length); } int size() { return count; }
  public Iterator<T> iterator() { return new Iterator<T>() { private int seen = 0; public boolean hasNext() { return seen < count; } @SuppressWarnings("unchecked") public T next() { return (T) items[(next - count + seen++ + items.length) % items.length]; } }; } }
@FunctionalInterface interface Three<A, B, C, R> { R apply(A a, B b, C c); } record Player(String name, int points) implements Comparable<Player> { public int compareTo(Player o) { return name.compareTo(o.name); } }`),

  java('which method is meant', `
    Show s = new Show(); Object o = "text"; Animal a = new Dog(); Integer boxed = 5; long big = 5; char c = 'c'; byte b = 1; int[] many = {1, 2};
    say(s.of("text"), s.of(o), s.of(5), s.of(boxed), s.of(big), s.of(c), s.of(2.5), s.of(b), s.of(a), s.of(new Dog()), s.of((Object) new Dog()), s.of(List.of(1)), s.of(new ArrayList<>()), s.of(Set.of()));
    say(s.many(), s.many(1), s.many(1, 2), s.many(1, 2, 3), s.many(many), s.wide(5), s.wide(big), s.boxed(5), s.boxed(boxed)); Visitor v = new Names(); say(a.accept(v), new Animal().accept(v), new Puppy().accept(v)); say(new Puppy().call(a), a.call(new Puppy()), a.call(a));
    say(Math.addExact((long) Integer.MAX_VALUE, 1), Math.toIntExact(5L), Math.multiplyExact(3, 4), Math.negateExact(3)); fails(() -> Math.addExact(Integer.MAX_VALUE, 1)); fails(() -> Math.multiplyExact(Long.MAX_VALUE, 2)); fails(() -> Math.toIntExact(3000000000L)); fails(() -> Math.incrementExact(Integer.MAX_VALUE));
    say(Long.MAX_VALUE, Long.MIN_VALUE, Long.MAX_VALUE + 1, (int) Long.MAX_VALUE, Long.hashCode(Long.MAX_VALUE), 1L << 40, 1L << 62, 1L << 63, (long) 1e30, (int) 1e30, String.format("%d %,d", Long.MAX_VALUE, 1L << 50), Long.MAX_VALUE > 5, Math.min(Long.MAX_VALUE, 3L), Long.parseLong("9223372036854775807") == Long.MAX_VALUE, 3000000000L * 3, 1L << 53);
    final int once; once = 4; say(once, new Tree(3).size(), Tree.of(1, 2).size(), new Outer().make().name(), Outer.first().name());`,
  `class Show { String of(Object o) { return "Object"; } String of(String o) { return "String"; } String of(int o) { return "int"; } String of(long o) { return "long"; } String of(double o) { return "double"; } String of(Integer o) { return "Integer"; } String of(Animal o) { return "Animal"; } String of(Dog o) { return "Dog"; } String of(List<?> o) { return "List"; } String of(Collection<?> o) { return "Collection"; }
  String many(int... n) { return "many " + n.length; } String many(int a) { return "one"; } String many(int a, int b) { return "two"; } String wide(long n) { return "long"; } String wide(Object n) { return "Object"; } String boxed(Integer n) { return "Integer"; } String boxed(Object n) { return "Object"; } }
interface Visitor { String visit(Animal a); String visit(Dog d); } class Names implements Visitor { public String visit(Animal a) { return "an animal"; } public String visit(Dog d) { return "a dog"; } }
class Animal { String accept(Visitor v) { return v.visit(this); } String call(Animal a) { return "animal, animal"; } } class Dog extends Animal { @Override String accept(Visitor v) { return v.visit(this); } @Override String call(Animal a) { return "dog, animal"; } String call(Dog d) { return "dog, dog"; } } class Puppy extends Dog {}
class Tree { private Node root; private int size; Tree(int n) { for (int i = 0; i < n; i++) root = new Node(root); } static Tree of(int... n) { return new Tree(n.length); } int size() { return size; } class Node { final Node next; Node(Node next) { this.next = next; size++; } } }
class Outer { private final String name = "outer"; Inner make() { return new Inner("made by " + name); } static Inner first() { return new Outer().make(); } record Inner(String name) {} }`),

  java('a doubly linked list by hand', `
    Lru<String, Integer> c = new Lru<>(2); c.put("a", 1); c.put("b", 2); say(c.get("a"), c.keys()); c.put("c", 3); say(c.get("b"), c.keys(), c.size()); c.put("a", 9); say(c.keys(), c.get("a")); c.put("d", 4); say(c.keys(), c.get("c"));`,
  `class Lru<K, V> { private static class Node<K, V> { final K key; V value; Node<K, V> before, after; Node(K key, V value) { this.key = key; this.value = value; } }
  private final int most; private final Map<K, Node<K, V>> nodes = new HashMap<>(); private final Node<K, V> first = new Node<>(null, null), last = new Node<>(null, null); Lru(int most) { this.most = most; first.after = last; last.before = first; }
  V get(K key) { Node<K, V> n = nodes.get(key); if (n == null) return null; cut(n); add(n); return n.value; } void put(K key, V value) { Node<K, V> n = nodes.get(key); if (n != null) { n.value = value; cut(n); add(n); return; } if (nodes.size() == most) { Node<K, V> old = last.before; cut(old); nodes.remove(old.key); } n = new Node<>(key, value); nodes.put(key, n); add(n); }
  private void cut(Node<K, V> n) { n.before.after = n.after; n.after.before = n.before; } private void add(Node<K, V> n) { n.after = first.after; n.before = first; first.after.before = n; first.after = n; } int size() { return nodes.size(); } List<K> keys() { List<K> out = new ArrayList<>(); for (Node<K, V> n = first.after; n != last; n = n.after) out.add(n.key); return out; } }`),
  java('letters that go into a byte', `
    byte[] b = new byte[4]; b[0] = 65; b[1] = (byte) 200; b[2] = '\\r'; say(b[0], b[1], b[2] == '\\r', Arrays.toString(b), (byte) 'a');
    byte[] text = "héllo".getBytes(StandardCharsets.UTF_8); say(text.length, new String(text, 0, 3, StandardCharsets.UTF_8), new String(text, StandardCharsets.UTF_8).length());
    fails(() -> new String(text, 4, 5, StandardCharsets.UTF_8));
    say(new String(new char[]{'a', 'b', 'c'}, 1, 2), String.valueOf(new char[]{'x', 'y'}));`),
  java('streams of bytes', `
    ByteArrayOutputStream out1 = new ByteArrayOutputStream(); out1.write(65); out1.write("bc".getBytes(StandardCharsets.UTF_8)); out1.write(new byte[]{'d', 'e', 'f'}, 1, 2); say(out1.size(), out1.toString(StandardCharsets.UTF_8), out1.toByteArray().length);
    InputStream in = new ByteArrayInputStream("*1\\r\\n$4\\r\\nPING\\r\\n".getBytes(StandardCharsets.UTF_8)); say((char) in.read(), new String(in.readNBytes(3), StandardCharsets.UTF_8).trim(), in.available());
    byte[] some = new byte[4]; say(in.read(some), new String(some, StandardCharsets.UTF_8).trim(), new String(in.readAllBytes(), StandardCharsets.UTF_8).trim(), in.read(), in.read(some), in.readNBytes(3).length);
    say(new ByteArrayInputStream(new byte[]{-1, -128, 127}).read());`),
  java('the hash of a plain value', 'say(Boolean.hashCode(true), Integer.hashCode(-7), Long.hashCode(-5L), Long.hashCode(4294967297L), Double.hashCode(1.5), Character.hashCode(\'a\'));'),
  java('threads take as long as the slowest', `
    long t = System.currentTimeMillis(); List<Thread> all = new ArrayList<>();
    for (int i = 1; i <= 3; i++) { int n = i; all.add(Thread.ofVirtual().start(() -> { try { Thread.sleep(100 * n); } catch (InterruptedException e) { } })); }
    say(all.get(2).isAlive(), all.get(0).isVirtual(), all.get(0).getName().isEmpty()); for (Thread x : all) { x.join(); } say((System.currentTimeMillis() - t) / 100, all.get(2).isAlive());
    Thread named = new Thread(() -> { }, "Bo"); say(named.getName(), named.isAlive(), named.isVirtual()); named.start(); named.join(); fails(named::start);`),
  java('futures of a virtual pool', `
    try (var pool = Executors.newVirtualThreadPerTaskExecutor()) { Future<Integer> f = pool.submit(() -> { Thread.sleep(300); return 7; }); say(f.isDone(), f.get(), f.isDone(), f.resultNow()); }`),
  java('two threads for four tasks', `
    long t = System.currentTimeMillis(); List<Future<String>> all = new ArrayList<>();
    try (ExecutorService pool = Executors.newFixedThreadPool(2)) { for (int i = 0; i < 4; i++) { int n = i; all.add(pool.submit(() -> { Thread.sleep(200); return Thread.currentThread().getName().replaceAll("-thread-\\\\d+|\\\\d+", "") + n; })); } say(all.get(3).isDone()); }
    for (Future<String> f : all) { say(f.get()); } say((System.currentTimeMillis() - t) / 100);`),
  java('what a task throws comes out at get', `
    ExecutorService pool = Executors.newFixedThreadPool(1); int zero = 0; Future<Integer> f = pool.submit(() -> 1 / zero);
    try { f.get(); } catch (ExecutionException e) { say(e.getMessage(), "|", e.getCause().getMessage(), "|", e); }
    try { pool.submit(() -> { Thread.sleep(400); return 1; }).get(100, TimeUnit.MILLISECONDS); } catch (TimeoutException e) { say("late", e.getMessage()); }
    pool.shutdown(); say(pool.isShutdown(), pool.awaitTermination(2, TimeUnit.SECONDS), pool.isTerminated());
    try { pool.submit(() -> 1); } catch (RejectedExecutionException e) { say("refused"); }`),
  java('futures that go on', `
    CompletableFuture<Integer> a = CompletableFuture.supplyAsync(() -> 3); CompletableFuture<Integer> b = CompletableFuture.supplyAsync(() -> 4);
    say(a.thenCombine(b, (x, y) -> x * y).thenApply(x -> x + 1).join(), CompletableFuture.allOf(a, b).join(), a.thenCompose(x -> CompletableFuture.supplyAsync(() -> x * 10)).join(), a.get());
    CompletableFuture<Integer> bad = CompletableFuture.supplyAsync(() -> { throw new IllegalStateException("no"); });
    fails(bad::join); say(bad.exceptionally(x -> 9).join(), bad.thenApply(x -> x + 1).handle((v, x) -> v + " " + x.getClass().getSimpleName() + " " + x.getCause().getMessage()).join(), bad.isCompletedExceptionally());
    try { bad.get(); } catch (ExecutionException e) { say(e.getMessage()); }
    try { bad.thenApply(x -> x + 1).get(); } catch (ExecutionException e) { say(e.getMessage(), e.getCause().getClass().getSimpleName()); }
    fails(() -> CompletableFuture.allOf(a, bad).join()); say(a.whenComplete((v, x) -> say("saw", v, x)).join());
    CompletableFuture<Integer> slow = CompletableFuture.supplyAsync(() -> { try { Thread.sleep(500); } catch (InterruptedException e) { } return 1; });
    say(slow.isDone(), slow.getNow(5), slow.copy().completeOnTimeout(-1, 100, TimeUnit.MILLISECONDS).join()); fails(() -> slow.copy().orTimeout(50, TimeUnit.MILLISECONDS).join()); say(slow.join());
    CompletableFuture<String> own = new CompletableFuture<>(); say(own.isDone(), own.complete("yes"), own.complete("again"), own.join());`),
  java('a try that closes what it opened', `
    try (Door a = new Door("a"); Door b = new Door("b")) { say("in", a.name, b.name); throw new IllegalStateException("x"); } catch (IllegalStateException e) { say("caught"); } finally { say("last"); } say(Door.said);
    try (Stuck c = new Stuck()) { throw new IllegalStateException("x"); } catch (Exception e) { say(e.getMessage(), e.getSuppressed().length, e.getSuppressed()[0].getMessage()); }
    try (Stuck c = new Stuck()) { say("fine so far"); } catch (Exception e) { say(e.getMessage(), e.getSuppressed().length); }
    try (Door none = null) { say(none == null); } say(Door.count());`, `
class Door implements AutoCloseable { static final List<String> said = new ArrayList<>(); final String name; Door(String name) { this.name = name; said.add("open " + name); } @Override public void close() { said.add("close " + name); } static int count() { try (Door d = new Door("c")) { return said.size(); } } }
class Stuck implements AutoCloseable { @Override public void close() throws Exception { throw new Exception("stuck"); } }`),
  java('a map that throws out the eldest', `
    Lru<String, Integer> l = new Lru<>(2); l.put("a", 1); l.put("b", 2); l.get("a"); l.put("c", 3); say(l.keySet(), l.size());`, `
class Lru<K, V> extends LinkedHashMap<K, V> { private final int max; Lru(int max) { super(16, 0.75f, true); this.max = max; } @Override protected boolean removeEldestEntry(Map.Entry<K, V> eldest) { return size() > max; } }`),
  java('numbers that may be missing', `    OptionalDouble d = OptionalDouble.of(2.5); OptionalInt i = OptionalInt.of(3); OptionalLong l = OptionalLong.of(4L);
    say(d.getAsDouble(), i.getAsInt(), l.getAsLong(), d.isPresent(), OptionalDouble.empty().isPresent(), OptionalInt.empty().isEmpty());
    say(OptionalDouble.empty().orElse(1.5), OptionalInt.empty().orElse(7), OptionalLong.empty().orElse(8L)); say(d, i, l, OptionalDouble.empty());
    IntToDoubleFunction half = n -> n / 2.0; say(half.applyAsDouble(5));`),
  java('a latch, and a value for each thread', `
    CountDownLatch l = new CountDownLatch(2); say(l.getCount(), l.await(50, TimeUnit.MILLISECONDS)); for (int i = 0; i < 2; i++) { new Thread(l::countDown).start(); } l.await(); say(l.getCount());
    ThreadLocal<String> t = ThreadLocal.withInitial(() -> "nobody"); t.set("Ada"); Thread x = new Thread(() -> say(t.get())); x.start(); x.join(); say(t.get()); t.remove(); say(t.get()); say(TimeUnit.MINUTES.toSeconds(2), TimeUnit.SECONDS, TimeUnit.SECONDS.toMillis(3));`),
  java('java: units of time, and dates with other parts', `
    LocalDateTime t = LocalDateTime.of(2028, 2, 29, 13, 47, 12);
    LocalDate d = LocalDate.of(2027, 1, 31);
    say(t.truncatedTo(ChronoUnit.MINUTES), t.truncatedTo(ChronoUnit.HOURS), t.truncatedTo(ChronoUnit.DAYS), t.truncatedTo(ChronoUnit.HALF_DAYS), t.truncatedTo(ChronoUnit.SECONDS));
    say(t.toLocalTime().truncatedTo(ChronoUnit.HOURS), Instant.parse("2027-03-03T10:20:30.456Z").truncatedTo(ChronoUnit.SECONDS), Instant.parse("2027-03-03T10:20:30.456Z").truncatedTo(ChronoUnit.DAYS));
    fails(() -> t.truncatedTo(ChronoUnit.WEEKS));
    say(t.plusMonths(1), t.minusMonths(13), t.plusYears(1), t.minusYears(4), t.withDayOfMonth(1), t.withHour(0), t.withMinute(5), t.withSecond(59));
    fails(() -> t.withDayOfMonth(30));
    fails(() -> t.withHour(24));
    say(d.plusMonths(1), d.plusYears(1), d.minusYears(3), d.withDayOfMonth(1).plusMonths(1).atStartOfDay(), d.lengthOfMonth(), d.getDayOfYear(), d.isLeapYear(), t.toLocalDate().lengthOfMonth(), t.toLocalDate().isLeapYear(), t.toLocalDate().getDayOfYear());
    say(t.getDayOfWeek(), t.getDayOfWeek().getValue(), d.getDayOfWeek().getValue());
    say(ChronoUnit.DAYS.between(d, d.plusMonths(2)), ChronoUnit.WEEKS.between(d, d.plusMonths(2)), ChronoUnit.MONTHS.between(d, LocalDate.of(2027, 3, 30)), ChronoUnit.MONTHS.between(d, LocalDate.of(2027, 3, 31)), ChronoUnit.YEARS.between(d, LocalDate.of(2020, 2, 1)), ChronoUnit.DAYS.between(d, d.minusDays(3)));
    say(ChronoUnit.MINUTES.between(t, t.plusSeconds(179)), ChronoUnit.HOURS.between(t.plusHours(5), t), ChronoUnit.DAYS.between(t, t.plusHours(47)), ChronoUnit.MONTHS.between(t, t.plusMonths(2).minusSeconds(1)), ChronoUnit.SECONDS.between(Instant.EPOCH, Instant.ofEpochSecond(90)));
    fails(() -> ChronoUnit.HOURS.between(d, d.plusDays(1)));
    say(ChronoUnit.MINUTES, ChronoUnit.HALF_DAYS, ChronoUnit.DAYS.name());
    ZonedDateTime night = LocalDateTime.of(2027, 10, 31, 1, 47).atZone(ZoneId.of("Europe/London"));
    say(night, night.plusHours(1), night.truncatedTo(ChronoUnit.HOURS), night.plusHours(1).truncatedTo(ChronoUnit.HOURS), night.truncatedTo(ChronoUnit.DAYS));
    say(night.toOffsetDateTime(), night.plusHours(1).toOffsetDateTime(), night.plusHours(1).toOffsetDateTime().getOffset(), night.toOffsetDateTime().toLocalDateTime(), night.toOffsetDateTime().toInstant());
    say(ChronoUnit.HOURS.between(night, night.plusDays(1)), ChronoUnit.DAYS.between(night, night.plusDays(1)), night.isBefore(night.plusHours(1)));
    say(LocalDateTime.of(2027, 3, 28, 1, 30).atZone(ZoneId.of("Europe/London")), LocalDateTime.of(2027, 3, 28, 1, 30).atZone(ZoneId.of("UTC")).toOffsetDateTime(), LocalDateTime.of(2027, 3, 28, 1, 30, 5).atZone(ZoneId.of("Asia/Kolkata")).toOffsetDateTime());`),
  java('java: a clock that is turned by hand, and lengths of time', `
    HandClock c = new HandClock(Instant.parse("2027-01-14T23:30:00Z"), ZoneOffset.UTC);
    say(c.millis(), LocalDate.now(c), LocalDateTime.now(c.withZone(ZoneId.of("Asia/Kolkata"))), ZonedDateTime.now(c), Instant.now(c));
    c.turn(Duration.ofMinutes(45)); say(LocalTime.now(c), LocalDate.now(c), c.instant(), c.asked());
    Clock d = c; say(d.getZone(), d.instant().equals(c.instant()), d instanceof HandClock);
    Clock e = new Clock() { public Instant instant() { return Instant.EPOCH; } public ZoneId getZone() { return ZoneOffset.UTC; } public Clock withZone(ZoneId z) { return this; } };
    say(e.millis(), LocalDate.now(e));
    Duration x = Duration.ofMillis(65100); say(x, x.toNanos(), x.plus(Duration.ofSeconds(5)), x.minus(Duration.ofMinutes(2)), x.multipliedBy(3), x.dividedBy(4), x.dividedBy(Duration.ofSeconds(10)), x.negated(), x.isPositive(), x.negated().abs(), x.plusMillis(1).minusSeconds(65), Duration.ofMillis(300).plusMillis(3), Duration.ZERO.isPositive());
    say(Duration.ofSeconds(-65), Duration.ofMillis(-1500).toMillis(), Duration.ofMillis(-1500).toSeconds(), Duration.ofHours(25).plusDays(1), Duration.ofMillis(1).dividedBy(1000));
    for (int by : new int[]{0, 1, -1, 4, -7, 8, 3}) { List<Integer> l = new ArrayList<>(List.of(1, 2, 3, 4)); Collections.rotate(l, by); say(by, l); }`, `
class HandClock extends Clock {
  private Instant now; private final ZoneId zone; private int asked;
  HandClock(Instant now, ZoneId zone) { this.now = now; this.zone = zone; }
  void turn(Duration by) { now = now.plus(by); }
  @Override public Instant instant() { asked++; return now; }
  @Override public ZoneId getZone() { return zone; }
  @Override public Clock withZone(ZoneId z) { return new HandClock(now, z); }
  int asked() { return asked; }
}`),
  java('java: the class of an exception', `
    try { throw new IllegalStateException("x"); } catch (RuntimeException e) {
      say(e.getClass() == IllegalStateException.class, e.getClass().equals(RuntimeException.class), e.getClass().getName(), IllegalStateException.class.getName(), Map.of(IllegalStateException.class, 1).get(e.getClass()), e.getClass().getSuperclass() == RuntimeException.class);
    }
    say(String.class.getName(), NoSuchElementException.class.getName(), NoSuchElementException.class.getSimpleName(), IllegalStateException.class.isInstance(new IllegalStateException()), RuntimeException.class.isAssignableFrom(IllegalStateException.class));
    say(Instant.MIN, Instant.MAX, Instant.MIN.isBefore(Instant.EPOCH), Instant.MAX.isAfter(Instant.now()), Instant.MIN.equals(Instant.MIN));`),
]


/** Mistakes that Java's compiler catches. Both must refuse them; ours has to say why in these words. */

export const REFUSED = [
  ['a clock that is not finished', 'class Hand extends Clock { public Instant instant() { return Instant.EPOCH; } public ZoneId getZone() { return ZoneOffset.UTC; } }', /Hand extends Clock, but has no withZone\(\)/],
  ['a method that Object keeps for itself', 'class A { long wait(long seconds) { return seconds; } }', /wait\(\) is final in Object/],
  ['a method like one of Object, but private', 'class A { private void notify() { } }', /notify\(\) is final in Object/],
  ['an annotation without the value it needs', '@interface Named { String value(); } @Named class A { }', /@Named needs a value for value/],
  ['an annotation with a value it doesn’t know', '@interface Named { String value() default "x"; } @Named(size = 3) class A { }', /@Named has nothing called size/],
  ['an annotation in the wrong place', '@Target(ElementType.METHOD) @interface Timed { } @Timed class A { }', /@Timed doesn’t fit here/],
  ['an annotation with a value of the wrong kind', '@interface Limit { int value(); } @Limit("3") class A { }', /String can’t be used where int is needed/],
  ['an interface used as an annotation', 'interface Timed { } @Timed class A { }', /Timed isn’t an annotation/],
  ['nobody deals with what invoke can throw', 'class A { Object n(java.lang.reflect.Method m) { return m.invoke(this); } }', /can throw IllegalAccessException/],
  ['nobody deals with what getDeclaredMethod can throw', 'class A { Object n() { return A.class.getDeclaredMethod("n"); } }', /can throw NoSuchMethodException/],
  ['a method of an abstract parent is missing', 'abstract class A { abstract int n(); } class B extends A { }', /B extends A, but has no n\(\)/],
  ['a method of a parent interface is missing', 'interface A { int n(); } interface C extends A { } class B implements C { }', /B says it implements C, but has no n\(\)/],
  ['a class made on the spot misses a method', 'interface A { int n(); int m(); } class B { A a = new A() { public int n() { return 1; } }; }', /has no m\(\)/],
  ['an enum constant is forgotten', 'enum E { ONE, TWO } class A { int n(E e) { return switch (e) { case ONE -> 1; }; } }', /This switch says nothing about TWO/],
  ['a sealed type is forgotten', 'sealed interface S permits P, Q {} record P() implements S {} record Q() implements S {} class A { int n(S s) { return switch (s) { case P p -> 1; }; } }', /This switch says nothing about Q/],
  ['a switch needs a default', 'class A { int n(int i) { return switch (i) { case 1 -> 1; }; } }', /This switch needs a default/],
  ['an outsider joins a sealed family', 'sealed interface S permits P {} record P() implements S {} record Q() implements S {}', /S is sealed, and doesn’t permit Q/],
  ['a final class can’t have children', 'final class A { } class B extends A { }', /A is final, so nothing can extend it/],
  ['a record can’t have children', 'record A() { } class B extends A { }', /A is a record, so nothing can extend it/],
  ['a final method stays as it is', 'class A { final int n() { return 1; } } class B extends A { @Override int n() { return 2; } }', /n\(\) is final in A/],
  ['a checked exception nobody mentions', 'class Full extends Exception { } class A { void go() { throw new Full(); } }', /Full is a checked exception/],
  ['a checked exception from a call', 'class Full extends Exception { } class A { void go() throws Full { throw new Full(); } void all() { go(); } }', /go\(\) can throw Full/],
  ['a checked exception from another object', 'class Full extends Exception { } class A { void go() throws Full { throw new Full(); } } class B { private final A a = new A(); void all() { a.go(); } }', /go\(\) can throw Full/],
  ['a method that promises less than its interface', 'interface I { void go(); } class Full extends Exception { } class A implements I { public void go() throws Full { throw new Full(); } }', /go\(\) in I doesn’t say it can throw Full/],
  ['a parent that needs something', 'class A { A(int n) { } } class B extends A { }', /A needs \(int n\)/],
  ['a parent that needs something, with a constructor', 'class A { A(int n) { } } class B extends A { B() { } }', /A needs \(int n\)/],
  ['weaker access than the interface', 'interface I { int n(); } class A implements I { int n() { return 1; } }', /n\(\) must be public/],
  ['a variable that changes, used in a class on the spot', 'class A { Runnable r() { int n = 1; n++; return new Runnable() { public void run() { int m = n; } }; } }', /n changes/],
  ['two methods that look the same', 'class A { int n(int a) { return 1; } int n(int b) { return 2; } }', /two methods called n/],
  ['a label that isn’t there', 'class A { void n() { while (true) { break outer; } } }', /outer/],
  ['a final field is changed', 'class A { private final int n; A(int n) { this.n = n; } void go() { n = 2; } }', /n is final, so it can’t be given a new value/],
  ['a final field with a value is set again', 'class A { private final int n = 1; A() { this.n = 2; } }', /n is final/],
  ['a final field of somebody else', 'class A { final int n = 1; } class B { void go(A a) { a.n++; } }', /n is final/],
  ['a final variable is changed', 'class A { int go() { final int n = 1; n = 2; return n; } }', /n is final/],
  ['a final parameter is changed', 'class A { int go(final int n) { n += 2; return n; } }', /n is final/],
  ['a constant is changed', 'interface I { int MAX = 5; } class A implements I { void go() { MAX = 6; } }', /MAX is final/],
  ['a record is changed', 'record A(int n) { void go() { this.n = 2; } }', /A record can’t be changed, so n is fixed/],
  ['a private field', 'class A { private int n; } class B { int go(A a) { return a.n; } }', /n is private to A/],
  ['a private method', 'class A { private int n() { return 1; } } class B { int go(A a) { return a.n(); } }', /n\(\) is private to A/],
  ['a private field of the parent', 'class A { private int n; } class B extends A { int go() { return this.n; } }', /n is private to A/],
  ['the field of a record', 'record A(int n) { } class B { int go(A a) { return a.n; } }', /n is private to A/],
  ['a field that isn’t there', 'class A { int count; } class B { int go(A a) { return a.cuont; } }', /A has nothing called cuont/],
  ['an inner class without its object', 'class Tree { class Node { } static Node make() { return new Node(); } }', /Node belongs to an object of Tree/],
  ['an inner class from another class', 'class Tree { class Node { } } class B { Object make() { return new Tree.Node(); } }', /Node belongs to an object of Tree/],
  ['an Object where text is needed', 'class A { String go(Map<String, Object> m) { String s = m.get("name"); return s; } }', /Object can’t be used where String is needed/],
  ['the wrong kind of value for a method', 'class A { void go(String s) { } void all() { go(5); } }', /go needs String for s, but was given int/],
  ['Entry without Map', 'class A { void go(Map<String, Integer> m) { for (Entry<String, Integer> e : m.entrySet()) e.getKey(); } }', /There is no class called Entry/],
  ['an own Lock takes the place of the library’s', 'class Lock { } class A { Lock lock = new ReentrantLock(); }', /ReentrantLock can’t be used where Lock is needed/],
  ['nobody deals with an interruption', 'class A { void nap() { Thread.sleep(5); } }', /Thread.sleep\(\) can throw InterruptedException, and nobody deals with it here/],
  ['nobody deals with what get can throw', 'class A { int n(Future<Integer> f) { return f.get(); } }', /get\(\) can throw InterruptedException/],
  ['nobody deals with a stream that breaks', 'class A { int n(java.io.InputStream in) { return in.read(); } }', /read\(\) can throw IOException/],
  ['nobody deals with what close can throw', 'class D implements AutoCloseable { public void close() throws Exception { } } class A { void n() { try (D d = new D()) { } } }', /close\(\).* can throw Exception/],
  ['something that can’t be closed in a try', 'class D { } class A { void n() { try (D d = new D()) { } } }', /D can’t be opened in the brackets of try/],
  ['nobody deals with an interrupted wait', 'class A { private final Semaphore s = new Semaphore(1); void go() { s.acquire(); } }', /acquire\(\) can throw InterruptedException/],
  ['nobody deals with an interrupted try', 'class A { private final Semaphore s = new Semaphore(1); boolean go() { return s.tryAcquire(1, TimeUnit.SECONDS); } }', /tryAcquire\(\) can throw InterruptedException/],
  ['a catch for a try that never waits', 'class A { private final Semaphore s = new Semaphore(1); boolean go() { try { return s.tryAcquire(); } catch (InterruptedException e) { return false; } } }', /Nothing in this try can throw InterruptedException/],
  ['a catch for what never happens', 'class A { int go() { try { return 1; } catch (InterruptedException e) { return 2; } } }', /Nothing in this try can throw InterruptedException/],
  ['a catch for what is caught inside already', 'class A { void go() { try { try { Thread.sleep(1); } catch (InterruptedException e) { } } catch (InterruptedException e) { } } }', /Nothing in this try can throw InterruptedException/],
  ['too few values for a method', 'class A { void go(String s, int n) { } void all() { go("a"); } }', /go needs \(String s, int n\)/],
]
