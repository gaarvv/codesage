package host;

import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.lang.management.ManagementFactory;
import java.lang.reflect.Array;
import java.lang.reflect.Constructor;
import java.lang.reflect.Executable;
import java.lang.reflect.Field;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.lang.reflect.ParameterizedType;
import java.lang.reflect.RecordComponent;
import java.lang.reflect.Type;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Deque;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Queue;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.BaseStream;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceClientConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import tools.jackson.databind.json.JsonMapper;

/**
 * Lets the checks of the design course use real Java objects. Every line is one thing to do, as JSON,
 * and gets one answer. Objects are named by numbers. Two calls can also race, on two real threads.
 */
class Objects {
  private static final JsonMapper JSON = new JsonMapper();
  private static final Random RANDOM = new Random();
  private static final long PATIENCE = 4_000; // milliseconds for one call
  /** Exceptions that nobody throws on purpose. */
  private static final Set<String> ACCIDENTS = Set.of("NullPointerException", "ClassCastException", "IndexOutOfBoundsException", "ArrayIndexOutOfBoundsException",
      "StringIndexOutOfBoundsException", "ArithmeticException", "StackOverflowError", "ConcurrentModificationException", "NegativeArraySizeException", "UnsupportedOperationException", "IllegalMonitorStateException");

  private static String home = "";
  private static final Map<Integer, Object> objects = new LinkedHashMap<>();
  private static final Map<Object, Integer> numbers = new IdentityHashMap<>();

  /** The learner's class isn't what the check asks for. */
  private static class Problem extends RuntimeException {
    Problem(String message) {
      super(message);
    }
  }

  /** What is called, and with what. Made before a race begins, so that it only has to go. */
  private interface Call {
    Object go() throws Exception;
  }

  @SuppressWarnings("unchecked")
  static String answer(String line) {
    Map<String, Object> wish = JSON.readValue(line, Map.class);
    Object out;
    try {
      out = switch ((String) wish.get("do")) {
        case "begin" -> {
          home = (String) wish.get("home");
          objects.clear();
          numbers.clear();
          yield Map.of();
        }
        case "main" -> main((String) wish.get("name"));
        case "shake" -> {
          shake(objects.get((Integer) wish.get("on")));
          yield Map.of();
        }
        case "redis" -> Map.of("value", view(template((Integer) wish.get("port"))));
        case "race" -> race((List<Map<String, Object>>) wish.get("calls"));
        default -> outcome(prepare(wish));
      };
    } catch (Throwable e) {
      out = failed(e);
    }
    return JSON.writeValueAsString(out);
  }

  private static final Map<Integer, StringRedisTemplate> templates = new LinkedHashMap<>();

  /** What Spring would hand to a class that wants to talk to Redis. */
  private static StringRedisTemplate template(int port) {
    return templates.computeIfAbsent(port, p -> {
      LettuceConnectionFactory factory = new LettuceConnectionFactory(new RedisStandaloneConfiguration("127.0.0.1", p),
          LettuceClientConfiguration.builder().commandTimeout(Duration.ofMillis(300)).build());
      factory.afterPropertiesSet();
      factory.start();
      return new StringRedisTemplate(factory);
    });
  }

  // ---- Doing things ----

  private static Call prepare(Map<String, Object> wish) throws Exception {
    List<?> args = (List<?>) wish.getOrDefault("args", List.of());
    String name = (String) wish.get("name");
    if (wish.get("do").equals("make")) {
      Class<?> type = type(name);
      if (type.isInterface() || Modifier.isAbstract(type.getModifiers())) throw new Problem("Nobody can create a " + name + " with new");
      for (Constructor<?> c : type.getDeclaredConstructors()) {
        Object[] values = Modifier.isPrivate(c.getModifiers()) ? null : fitting(c, args);
        if (values != null) return () -> c.newInstance(values);
      }
      throw new Problem("No constructor of " + name + " takes " + args);
    }
    Object on = wish.get("on") instanceof Integer number ? objects.get(number) : null;
    Class<?> type = on != null ? on.getClass() : type((String) wish.get("of"));
    if (wish.get("do").equals("read")) {
      String big = Character.toUpperCase(name.charAt(0)) + name.substring(1);
      for (String n : List.of(name, "get" + big, "is" + big)) for (Method m : methods(type, n)) if (m.getParameterCount() == 0) return () -> { m.setAccessible(true); return m.invoke(on); };
      for (Class<?> c = type; c != null; c = c.getSuperclass()) for (Field f : c.getDeclaredFields()) if (f.getName().equals(name) && !Modifier.isPrivate(f.getModifiers())) return () -> { f.setAccessible(true); return f.get(on); };
      throw new Problem(type.getSimpleName() + " has no " + name + " that others can read");
    }
    for (Method m : methods(type, name)) {
      Object[] values = on == null && !Modifier.isStatic(m.getModifiers()) ? null : fitting(m, args);
      if (values != null) return () -> m.invoke(on, values);
    }
    throw new Problem("No method " + name + " of " + type.getSimpleName() + " takes " + args);
  }

  private static Map<String, Object> outcome(Call call) {
    try {
      return Map.of("value", view(call.go()));
    } catch (Throwable e) {
      return failed(e);
    }
  }

  private static Map<String, Object> failed(Throwable e) {
    Throwable real = e instanceof InvocationTargetException && e.getCause() != null ? e.getCause() : e;
    if (real instanceof Problem) return Map.of("problem", real.getMessage());
    String type = real.getClass().getSimpleName();
    if (e == real && !(real instanceof StackOverflowError)) return Map.of("problem", "The comparison itself broke: " + real);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("type", type);
    out.put("message", real.getMessage());
    out.put("accident", ACCIDENTS.contains(type));
    return Map.of("refused", out);
  }

  /** Both calls at the same moment, on two threads. One of them starts a tiny bit later, each time by another bit. */
  private static Map<String, Object> race(List<Map<String, Object>> wishes) throws Exception {
    List<Object> results = new ArrayList<>(Arrays.asList(null, null));
    AtomicInteger ready = new AtomicInteger();
    int late = RANDOM.nextInt(2);
    long by = switch (RANDOM.nextInt(5)) { case 0 -> 0; case 1 -> RANDOM.nextInt(300); case 2 -> RANDOM.nextInt(3_000); case 3 -> RANDOM.nextInt(30_000); default -> RANDOM.nextInt(120_000); };
    List<Thread> threads = new ArrayList<>();
    for (int i = 0; i < 2; i++) {
      Call call = prepare(wishes.get(i));
      int me = i;
      Thread thread = new Thread(() -> {
        ready.incrementAndGet();
        while (ready.get() < 2) Thread.onSpinWait();
        if (me == late) for (long until = System.nanoTime() + by; System.nanoTime() < until;) Thread.onSpinWait();
        Object value = null;
        Throwable error = null;
        try {
          value = call.go();
        } catch (Throwable e) {
          error = e;
        }
        synchronized (results) {
          results.set(me, error == null ? new Object[] {value} : error);
        }
      });
      thread.setDaemon(true); // Whoever got stuck may not keep the process alive.
      threads.add(thread);
    }
    threads.forEach(Thread::start);
    for (long until = System.currentTimeMillis() + PATIENCE; threads.stream().anyMatch(Thread::isAlive);) {
      for (Thread t : threads) t.join(20);
      boolean stuck = threads.stream().anyMatch(Thread::isAlive) && ManagementFactory.getThreadMXBean().findDeadlockedThreads() != null;
      if (stuck) return Map.of("stuck", "Both threads wait for a lock that the other one has");
      if (System.currentTimeMillis() > until) return Map.of("stuck", "It never ended");
    }
    List<Object> out = new ArrayList<>();
    for (Object r : results) out.add(r instanceof Throwable e ? failed(e) : Map.of("value", view(((Object[]) r)[0])));
    return Map.of("results", out);
  }

  /** Runs a main method, and gives back what it printed. */
  private static Map<String, Object> main(String name) throws Exception {
    PrintStream before = System.out;
    ByteArrayOutputStream said = new ByteArrayOutputStream();
    Method main = type(name).getDeclaredMethod("main", String[].class);
    main.setAccessible(true);
    try {
      System.setOut(new PrintStream(said, true, StandardCharsets.UTF_8));
      main.invoke(null, (Object) new String[0]);
    } finally {
      System.setOut(before);
    }
    return Map.of("said", said.toString(StandardCharsets.UTF_8));
  }

  private static void shake(Object o) {
    if (o instanceof Collection<?> c) {
      if (c.isEmpty()) c.add(null);
      else c.clear();
    } else if (o instanceof Map<?, ?> m) {
      if (m.isEmpty()) m.put(null, null);
      else m.clear();
    } else if (o != null && o.getClass().isArray() && Array.getLength(o) > 0) {
      Array.set(o, 0, Array.get(Array.newInstance(o.getClass().getComponentType(), 1), 0));
    }
  }

  // ---- Finding things ----

  private static Class<?> type(String name) {
    try {
      return Class.forName(home + "." + name);
    } catch (ClassNotFoundException e) {
      throw new Problem("There is no class called " + name);
    }
  }

  /** The methods with this name that others may call, the class's own ones first. */
  private static List<Method> methods(Class<?> type, String name) {
    List<Method> out = new ArrayList<>();
    for (Class<?> c = type; c != null; c = c.getSuperclass()) out.addAll(Arrays.asList(c.getDeclaredMethods()));
    out.addAll(Arrays.asList(type.getMethods())); // also what an interface gives
    return out.stream().filter(m -> m.getName().equals(name) && !m.isBridge() && !Modifier.isPrivate(m.getModifiers()) && !Modifier.isAbstract(m.getModifiers())).toList();
  }

  /** The values as this method wants them, or null if it wants something else. */
  private static Object[] fitting(Executable e, List<?> args) {
    int count = e.getParameterCount();
    boolean many = e.isVarArgs();
    if (many ? args.size() < count - 1 : args.size() != count) return null;
    e.setAccessible(true);
    Type[] types = e.getGenericParameterTypes().length == count ? e.getGenericParameterTypes() : e.getParameterTypes();
    try {
      Object[] out = new Object[count];
      for (int i = 0; i < count; i++) out[i] = many && i == count - 1 ? value(args.subList(i, args.size()), types[i], e.getParameterTypes()[i]) : value(args.get(i), types[i], e.getParameterTypes()[i]);
      return out;
    } catch (Problem doesNotFit) {
      return null;
    }
  }

  /** A value from JSON, as Java wants it. {"$": 7} is object number 7. */
  private static Object value(Object json, Type type, Class<?> raw) {
    if (json == null) {
      if (raw.isPrimitive()) throw new Problem("null doesn't fit");
      return null;
    }
    if (json instanceof Map<?, ?> m && m.get("$") instanceof Integer number) return fits(objects.get(number), raw);
    if (json instanceof Number n && !(raw == Object.class)) {
      boolean isWhole = n instanceof Integer || n instanceof Long;
      if ((raw == int.class || raw == Integer.class) && n instanceof Integer) return n.intValue();
      if ((raw == long.class || raw == Long.class) && isWhole) return n.longValue();
      if (raw == double.class || raw == Double.class) return n.doubleValue();
      throw new Problem(n + " doesn't fit");
    }
    if (json instanceof Boolean && raw == boolean.class) return json;
    if (json instanceof String s && raw.isEnum()) {
      for (Object constant : raw.getEnumConstants()) if (((Enum<?>) constant).name().equals(s)) return constant;
      throw new Problem(s + " doesn't fit");
    }
    if (json instanceof String s && (raw == char.class || raw == Character.class) && s.length() == 1) return s.charAt(0);
    if (json instanceof List<?> list) {
      if (raw.isArray()) {
        Object out = Array.newInstance(raw.getComponentType(), list.size());
        for (int i = 0; i < list.size(); i++) Array.set(out, i, value(list.get(i), raw.getComponentType(), raw.getComponentType()));
        return out;
      }
      Collection<Object> out = Set.class.isAssignableFrom(raw) ? new LinkedHashSet<>() : raw == Deque.class || raw == Queue.class ? new ArrayDeque<>() : new ArrayList<>();
      for (Object x : list) out.add(value(x, part(type, 0), rawOf(part(type, 0))));
      return fits(out, raw);
    }
    if (json instanceof Map<?, ?> map) {
      if (raw.isRecord()) {
        RecordComponent[] parts = raw.getRecordComponents();
        List<Object> args = new ArrayList<>();
        for (RecordComponent p : parts) args.add(map.get(p.getName()));
        try {
          Constructor<?> c = raw.getDeclaredConstructor(Arrays.stream(parts).map(RecordComponent::getType).toArray(Class[]::new));
          Object[] values = fitting(c, args);
          if (values != null) return c.newInstance(values);
        } catch (ReflectiveOperationException e) {
          throw new Problem(e.toString());
        }
        throw new Problem(map + " doesn't fit");
      }
      Map<Object, Object> out = new LinkedHashMap<>();
      map.forEach((k, v) -> out.put(value(k, part(type, 0), rawOf(part(type, 0))), value(v, part(type, 1), rawOf(part(type, 1)))));
      return fits(out, raw);
    }
    return fits(json, raw);
  }

  private static Object fits(Object o, Class<?> raw) {
    if (!raw.isInstance(o)) throw new Problem(o + " doesn't fit");
    return o;
  }

  private static Type part(Type type, int i) {
    return type instanceof ParameterizedType p && p.getActualTypeArguments().length > i ? p.getActualTypeArguments()[i] : Object.class;
  }

  private static Class<?> rawOf(Type type) {
    return type instanceof Class<?> c ? c : type instanceof ParameterizedType p ? (Class<?>) p.getRawType() : Object.class;
  }

  // ---- Showing things ----

  private static int number(Object o) {
    return numbers.computeIfAbsent(o, x -> {
      int number = numbers.size() + 1;
      objects.put(number, o);
      return number;
    });
  }

  /** What JavaScript gets to see of a value: { plain }, { list, id }, { map, id } or { type, id, keys, values }. */
  private static Map<String, Object> view(Object o) {
    Map<String, Object> out = new LinkedHashMap<>();
    if (o instanceof Optional<?> maybe) return view(maybe.orElse(null));
    if (o == null || o instanceof String || o instanceof Number && o.getClass().getName().startsWith("java.lang.") || o instanceof Boolean) {
      out.put("plain", o);
    } else if (o instanceof Enum<?> e) {
      out.put("plain", e.name());
    } else if (o instanceof Number n) {
      out.put("plain", n.doubleValue());
    } else if (o instanceof Collection<?> || o.getClass().isArray() || o instanceof BaseStream<?, ?>) {
      List<Object> items = new ArrayList<>();
      if (o instanceof Collection<?> c) c.forEach(x -> items.add(view(x)));
      else if (o instanceof BaseStream<?, ?> s) s.iterator().forEachRemaining(x -> items.add(view(x)));
      else for (int i = 0; i < Array.getLength(o); i++) items.add(view(Array.get(o, i)));
      out.put("list", items);
      out.put("id", number(o));
    } else if (o instanceof Map<?, ?> m) {
      List<Object> entries = new ArrayList<>();
      m.forEach((k, v) -> entries.add(List.of(String.valueOf(k), view(v))));
      out.put("map", entries);
      out.put("id", number(o));
    } else if (o instanceof Map.Entry<?, ?> e) {
      out.put("map", List.of(List.of(String.valueOf(e.getKey()), view(e.getValue()))));
      out.put("id", number(o));
    } else if (o instanceof StringRedisTemplate) {
      out.put("type", "StringRedisTemplate");
      out.put("id", number(o));
    } else if (o.getClass().getName().startsWith(home + ".")) {
      out.put("type", o.getClass().getSimpleName());
      out.put("id", number(o));
      Map<String, Object> values = new LinkedHashMap<>();
      if (o.getClass().isRecord()) for (RecordComponent part : o.getClass().getRecordComponents()) {
        try {
          part.getAccessor().setAccessible(true);
          values.put(part.getName(), view(part.getAccessor().invoke(o)));
        } catch (ReflectiveOperationException e) {
          throw new Problem(e.toString());
        }
      }
      out.put("values", values);
      out.put("exposed", exposed(o));
    } else {
      out.put("plain", String.valueOf(o));
    }
    return out;
  }

  /** The first field that others can write, or whose content they can change. */
  private static String exposed(Object o) {
    for (Class<?> c = o.getClass(); c != null && c.getName().startsWith(home + "."); c = c.getSuperclass()) {
      for (Field f : c.getDeclaredFields()) {
        Class<?> t = f.getType();
        boolean isPlain = t.isPrimitive() || t == String.class || Number.class.isAssignableFrom(t) || t == Boolean.class || t.isRecord() || t.isEnum();
        int mods = f.getModifiers();
        if (!f.isSynthetic() && !Modifier.isPrivate(mods) && !Modifier.isStatic(mods) && !(Modifier.isFinal(mods) && isPlain)) return f.getName();
      }
    }
    return null;
  }
}
