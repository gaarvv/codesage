// The Java behind Sprout, a small Spring: what learners get, what they begin with, and one good solution.
import { file } from '../parts.js'

export const GIVEN = [
  file('Labels.java', `/** Sprout looks after this class. In Spring: @Component. */
@Retention(RetentionPolicy.RUNTIME)
@interface Part {}

/** If several parts fit, take this one. In Spring: @Primary. */
@Retention(RetentionPolicy.RUNTIME)
@interface Preferred {}

/** This method makes a part. In Spring: @Bean. */
@Retention(RetentionPolicy.RUNTIME)
@interface Make {}

/** Runs once, when the part is ready. In Spring: @PostConstruct. */
@Retention(RetentionPolicy.RUNTIME)
@interface OnStart {}

/** Runs when the app stops. In Spring: @PreDestroy. */
@Retention(RetentionPolicy.RUNTIME)
@interface OnStop {}

/** Every call from outside goes into the diary. In Spring you’d write an aspect. */
@Retention(RetentionPolicy.RUNTIME)
@interface Logged {}
`),
  file('Recipe.java', `/**
 * How to get one part: its name, its type, what it needs, and how it’s made.
 * The maker gets a value for each need, in the same order, and gives back the finished object.
 */
record Recipe(String name, Class<?> type, List<Parameter> needs, Function<List<Object>, Object> maker) {}
`),
  file('Mirror.java', `/** Java’s own mirror, a little easier to hold: nothing here needs a try. */
class Mirror {

  /** CoffeeMachine becomes coffeeMachine. */
  static String nameOf(Class<?> type) {
    String name = type.getSimpleName();
    return name.substring(0, 1).toLowerCase() + name.substring(1);
  }

  /** What a list is made of. For a parameter List<Payment> it’s Payment. */
  static Class<?> inside(Parameter list) {
    ParameterizedType full = (ParameterizedType) list.getParameterizedType();
    return (Class<?>) full.getActualTypeArguments()[0];
  }

  /** Like new, but for a class that nobody knew before. */
  static Object make(Constructor<?> constructor, List<Object> values) {
    try {
      constructor.setAccessible(true);
      return constructor.newInstance(values.toArray());
    } catch (ReflectiveOperationException e) {
      throw plain(e);
    }
  }

  /** Calls a method of an object. What the method throws comes out as it was. */
  static Object call(Method method, Object on, List<Object> values) {
    try {
      method.setAccessible(true);
      return method.invoke(on, values.toArray());
    } catch (ReflectiveOperationException e) {
      throw plain(e);
    }
  }

  /** The same method in another class. An interface has no labels on its methods, and the class behind it has. */
  static Method same(Method method, Class<?> type) {
    try {
      return type.getDeclaredMethod(method.getName(), method.getParameterTypes());
    } catch (NoSuchMethodException e) {
      return method;
    }
  }

  private static RuntimeException plain(ReflectiveOperationException e) {
    if (e.getCause() instanceof RuntimeException real) {
      return real;
    }
    return new IllegalStateException(e);
  }
}
`),
  file('Diary.java', `/** What happened around the methods with @Logged. */
class Diary {
  private final List<String> lines = new ArrayList<>();

  void gave(String method, List<Object> values, Object result) {
    lines.add(call(method, values) + " gave " + result);
  }

  void failed(String method, List<Object> values, RuntimeException why) {
    lines.add(call(method, values) + " failed: " + why.getMessage());
  }

  List<String> lines() {
    return lines;
  }

  private String call(String method, List<Object> values) {
    return method + "(" + String.join(", ", values.stream().map(String::valueOf).toList()) + ")";
  }
}
`),
  file('SproutException.java', `/** Sprout can’t grow this app, and says why. */
class SproutException extends RuntimeException {
  SproutException(String message) {
    super(message);
  }
}
`),
  file('Examples.java', `/** Every example app has one part with this promise. The page lets it run. */
interface Day {
  /** What it has to say. The list may go on growing while the app stops. */
  List<String> run();
}

/** An app for Sprout: the part that runs, and all its classes. Real Spring finds them by itself, in the folders. */
record Example(String id, String name, String about, Class<?> day, List<Class<?>> classes) {}

class Examples {

  static final List<Example> ALL = List.of(
      new Example("cafe", "A café", "Parts that need each other", Barista.class,
          List.of(Barista.class, CoffeeMachine.class, Crumbs.class, Water.class, Grinder.class, Beans.class)),
      new Example("kiosk", "A kiosk", "An interface, and two that keep its promise", Till.class,
          List.of(Till.class, Payment.class, Card.class, Cash.class)),
      new Example("bakery", "A bakery", "An oven from the factory, without any label", Baker.class,
          List.of(Baker.class, Helper.class, Workshop.class, Gas.class)),
      new Example("theatre", "A theatre", "Light on, curtain up, and back again", Show.class,
          List.of(Show.class, Stage.class, Light.class, Programme.class)),
      new Example("purse", "A purse", "Somebody writes down every payment", Shopper.class,
          List.of(Shopper.class, Purse.class)),
      new Example("radio", "A radio", "Something is missing here", Radio.class,
          List.of(Radio.class, Antenna.class)),
      new Example("concert", "A concert", "Two pianos, and one pianist", Pianist.class,
          List.of(Pianist.class, Grand.class, Upright.class)),
      new Example("farm", "A farm", "Who came first?", Farm.class,
          List.of(Farm.class, Hen.class, Egg.class)));

  static Example find(String id) {
    return ALL.stream().filter(app -> app.id().equals(id)).findFirst()
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }
}
`),
  file('Cafe.java', `@Part
class Barista implements Day {
  private final CoffeeMachine machine;
  private final Water water;

  Barista(CoffeeMachine machine, Water water) {
    this.machine = machine;
    this.water = water;
  }

  @Override
  public List<String> run() {
    return List.of(machine.brew(), machine.brew(), "Water left: " + water.left());
  }
}

@Part
class CoffeeMachine {
  private final Water water;
  private final Grinder grinder;

  CoffeeMachine(Water water, Grinder grinder) {
    this.water = water;
    this.grinder = grinder;
  }

  String brew() {
    water.take(2);
    return "Espresso from " + grinder.grind();
  }
}

@Part
class Grinder {
  private final Beans beans;

  Grinder(Beans beans) {
    this.beans = beans;
  }

  String grind() {
    return "fresh " + beans.kind();
  }
}

@Part
class Beans {
  String kind() {
    return "arabica";
  }
}

@Part
class Water {
  private int left = 10;

  void take(int cups) {
    left -= cups;
  }

  int left() {
    return left;
  }
}

/** No label. Sprout should leave it alone. */
class Crumbs {}
`),
  file('Kiosk.java', `interface Payment {
  String name();

  String pay(int cents);
}

@Part
class Till implements Day {
  private final Payment usual;
  private final List<Payment> all;

  Till(Payment usual, List<Payment> all) {
    this.usual = usual;
    this.all = all;
  }

  @Override
  public List<String> run() {
    return List.of(usual.pay(250), "We take " + String.join(" and ", all.stream().map(Payment::name).toList()));
  }
}

@Part
class Card implements Payment {
  @Override
  public String name() {
    return "cards";
  }

  @Override
  public String pay(int cents) {
    return cents + " cents by card";
  }
}

@Part
@Preferred
class Cash implements Payment {
  @Override
  public String name() {
    return "coins";
  }

  @Override
  public String pay(int cents) {
    return cents + " cents in coins";
  }
}
`),
  file('Bakery.java', `/** It came from the factory. It isn’t your class, so you can’t put a label on it. */
class Oven {
  private final int heat;
  private int baked;

  Oven(int heat) {
    this.heat = heat;
  }

  String bake(String what) {
    baked++;
    return what + " at " + heat + " degrees, number " + baked;
  }
}

/** But you can write a method that makes one. */
@Part
class Workshop {

  @Make
  Oven oven(Gas gas) {
    return new Oven(gas.flame() * 2);
  }

  @Make
  Clock clock() {
    return Clock.fixed(Instant.parse("2026-03-14T05:30:00Z"), ZoneOffset.UTC);
  }
}

@Part
class Gas {
  int flame() {
    return 110;
  }
}

@Part
class Helper {
  private final Oven oven;

  Helper(Oven oven) {
    this.oven = oven;
  }

  String help() {
    return oven.bake("Rolls");
  }
}

@Part
class Baker implements Day {
  private final Clock clock;
  private final Oven oven;
  private final Helper helper;

  Baker(Clock clock, Oven oven, Helper helper) {
    this.clock = clock;
    this.oven = oven;
    this.helper = helper;
  }

  @Override
  public List<String> run() {
    return List.of("It’s " + LocalTime.now(clock), oven.bake("Bread"), helper.help());
  }
}
`),
  file('Theatre.java', `@Part
class Show implements Day {
  private final Stage stage;
  private final Programme programme;

  Show(Stage stage, Programme programme) {
    this.stage = stage;
    this.programme = programme;
  }

  @Override
  public List<String> run() {
    programme.add("The show goes on");
    return programme.lines();
  }

  @OnStop
  void bow() {
    programme.add("The actors bow");
  }
}

@Part
class Stage {
  private final Light light;
  private final Programme programme;

  Stage(Light light, Programme programme) {
    this.light = light;
    this.programme = programme;
  }

  @OnStart
  void open() {
    programme.add("The curtain opens");
  }

  @OnStop
  void close() {
    programme.add("The curtain falls");
  }
}

@Part
class Light {
  private final Programme programme;

  Light(Programme programme) {
    this.programme = programme;
  }

  @OnStart
  void on() {
    programme.add("The light goes on");
  }

  @OnStop
  void off() {
    programme.add("The light goes off");
  }
}

@Part
class Programme {
  private final List<String> lines = new ArrayList<>();

  void add(String line) {
    lines.add(line);
  }

  List<String> lines() {
    return lines;
  }
}
`),
  file('Money.java', `interface Account {
  /** Gives back what’s left. */
  int pay(int cents);

  int payTwice(int cents);

  int left();
}

@Part
class Purse implements Account {
  private int cents = 1000;

  @Logged
  @Override
  public int pay(int amount) {
    if (amount > cents) {
      throw new IllegalStateException("Not enough money");
    }
    cents -= amount;
    return cents;
  }

  /** Calls its own method, and not that of a stand-in. */
  @Override
  public int payTwice(int amount) {
    pay(amount);
    return pay(amount);
  }

  @Override
  public int left() {
    return cents;
  }
}

@Part
class Shopper implements Day {
  private final Account account;

  Shopper(Account account) {
    this.account = account;
  }

  @Override
  public List<String> run() {
    List<String> lines = new ArrayList<>();
    lines.add("After the apples: " + account.pay(250));
    try {
      account.pay(9000);
    } catch (IllegalStateException e) {
      lines.add("No bicycle: " + e.getMessage());
    }
    lines.add("After two ice creams: " + account.payTwice(100));
    lines.add("Left: " + account.left());
    return lines;
  }
}
`),
  file('Broken.java', `// Three apps that nobody can start. Sprout should say why, so well that you could repair them.

@Part
class Radio implements Day {
  private final Antenna antenna;

  Radio(Antenna antenna) {
    this.antenna = antenna;
  }

  @Override
  public List<String> run() {
    return List.of("Good morning");
  }
}

/** Somebody forgot the label. */
class Antenna {}

interface Piano {}

@Part
class Grand implements Piano {}

@Part
class Upright implements Piano {}

@Part
class Pianist implements Day {
  private final Piano piano;

  Pianist(Piano piano) {
    this.piano = piano;
  }

  @Override
  public List<String> run() {
    return List.of("Plink");
  }
}

@Part
class Farm implements Day {
  private final Hen hen;

  Farm(Hen hen) {
    this.hen = hen;
  }

  @Override
  public List<String> run() {
    return List.of("Cluck");
  }
}

@Part
class Hen {
  private final Egg egg;

  Hen(Egg egg) {
    this.egg = egg;
  }
}

@Part
class Egg {
  private final Hen hen;

  Egg(Hen hen) {
    this.hen = hen;
  }
}
`),
  file('Look.java', `/** Looks into the finished parts, so that the page can draw what they really hold. */
class Look {

  static boolean isStandIn(Object thing) {
    return Proxy.isProxyClass(thing.getClass());
  }

  /** The names of the parts that this one holds. */
  static List<String> inside(Object thing, Map<String, Object> parts, List<Class<?>> classes) {
    Object real = isStandIn(thing) ? behind(thing, classes) : thing;
    if (!classes.contains(real.getClass())) {
      return List.of();
    }
    Set<String> found = new LinkedHashSet<>();
    for (Object value : values(real)) {
      List<?> several = value instanceof List<?> list ? list : List.of(value);
      for (Object one : several) {
        parts.forEach((name, part) -> {
          if (part == one) {
            found.add(name);
          }
        });
      }
    }
    return List.copyOf(found);
  }

  /** What a stand-in stands in front of. */
  private static Object behind(Object standIn, List<Class<?>> classes) {
    return values(Proxy.getInvocationHandler(standIn)).stream()
        .filter(value -> classes.contains(value.getClass()))
        .findFirst().orElse("nothing");
  }

  private static List<Object> values(Object thing) {
    List<Object> values = new ArrayList<>();
    for (Field field : thing.getClass().getDeclaredFields()) {
      try {
        field.setAccessible(true);
        Object value = field.get(thing);
        if (value != null) {
          values.add(value);
        }
      } catch (IllegalAccessException e) {
        throw new IllegalStateException(e);
      }
    }
    return values;
  }
}
`),
  file('Lab.java', `/** Lets the page grow one of the example apps in your container. */
@RestController
@RequestMapping("/api/apps")
class Lab {

  record Choice(String id, String name, String about) {}

  record Plan(String name, String type, List<String> needs) {}

  /** A finished part: its name, its type, and the parts it holds. */
  record Made(String name, String type, List<String> has, boolean standIn) {}

  record Report(List<Made> parts, List<String> said, List<String> afterwards, List<String> diary, String problem) {}

  @GetMapping
  List<Choice> all() {
    return Examples.ALL.stream().map(app -> new Choice(app.id(), app.name(), app.about())).toList();
  }

  @GetMapping("/{id}/recipes")
  List<Plan> recipes(@PathVariable String id) {
    return new Container(Examples.find(id).classes()).recipes().stream()
        .map(recipe -> new Plan(recipe.name(), recipe.type().getSimpleName(), recipe.needs().stream().map(Lab::text).toList()))
        .toList();
  }

  /** Makes the parts, lets the app run, and stops it again. */
  @PostMapping("/{id}/run")
  Report run(@PathVariable String id) {
    Example app = Examples.find(id);
    Container container = new Container(app.classes());
    try {
      container.start();
      List<String> lines = ((Day) container.get(app.day())).run();
      List<String> said = List.copyOf(lines);
      container.stop();
      return new Report(made(container, app), said, List.copyOf(lines.subList(said.size(), lines.size())), container.diary().lines(), null);
    } catch (SproutException e) {
      return new Report(made(container, app), List.of(), List.of(), List.of(), e.getMessage());
    }
  }

  private List<Made> made(Container container, Example app) {
    Map<String, Object> parts = container.parts();
    return parts.entrySet().stream().map(part -> new Made(part.getKey(), typeOf(container, part.getKey()),
        Look.inside(part.getValue(), parts, app.classes()), Look.isStandIn(part.getValue()))).toList();
  }

  private String typeOf(Container container, String name) {
    return container.recipes().stream().filter(recipe -> recipe.name().equals(name)).findFirst().map(recipe -> recipe.type().getSimpleName()).orElse("?");
  }

  private static String text(Parameter need) {
    return need.getType() == List.class ? "List<" + Mirror.inside(need).getSimpleName() + ">" : need.getType().getSimpleName();
  }
}
`),
]

export const START = {
  'Container.java': `/** Makes the parts of an app, and gives each of them what it needs. */
class Container {
  private final Diary diary = new Diary();

  /** Writes a recipe for every class with the label @Part. */
  Container(List<Class<?>> classes) {
  }

  List<Recipe> recipes() {
    return List.of();
  }

  /** Makes all parts. */
  void start() {
  }

  /** The finished parts by their names, in the order in which they were made. */
  Map<String, Object> parts() {
    return Map.of();
  }

  /** The part of this type. */
  Object get(Class<?> type) {
    throw new SproutException("Nobody makes a " + type.getSimpleName());
  }

  /** Lets every part tidy up. The last one goes first. */
  void stop() {
  }

  Diary diary() {
    return diary;
  }
}
`,
  'StandIn.java': `/** Looks like a part, and gets every call before the part does. */
class StandIn implements InvocationHandler {
  private final Object real;
  private final Diary diary;

  private StandIn(Object real, Diary diary) {
    this.real = real;
    this.diary = diary;
  }

  /** A stand-in, if one of the methods has the label @Logged. Otherwise the part itself. */
  static Object around(Object real, Diary diary) {
    return real;
  }

  /** Runs for every call. \`given\` is null if the method takes no values. */
  @Override
  public Object invoke(Object me, Method method, Object[] given) {
    return null;
  }
}
`,
}

export const SOLUTION = {
  'Container.java': `/** Makes the parts of an app, and gives each of them what it needs. */
class Container {
  private final Diary diary = new Diary();
  private final List<Recipe> recipes = new ArrayList<>();
  private final Map<String, Object> parts = new LinkedHashMap<>();
  private final List<String> making = new ArrayList<>();
  private final Deque<Object> running = new ArrayDeque<>();

  /** Writes a recipe for every class with the label @Part. */
  Container(List<Class<?>> classes) {
    for (Class<?> type : classes) {
      if (type.isAnnotationPresent(Part.class)) {
        learn(type);
      }
    }
  }

  private void learn(Class<?> type) {
    Constructor<?> constructor = type.getDeclaredConstructors()[0];
    Recipe recipe = new Recipe(Mirror.nameOf(type), type, List.of(constructor.getParameters()), values -> Mirror.make(constructor, values));
    recipes.add(recipe);
    for (Method method : type.getDeclaredMethods()) {
      if (method.isAnnotationPresent(Make.class)) {
        recipes.add(new Recipe(method.getName(), method.getReturnType(), List.of(method.getParameters()), values -> Mirror.call(method, part(recipe), values)));
      }
    }
  }

  List<Recipe> recipes() {
    return recipes;
  }

  /** Makes all parts. */
  void start() {
    for (Recipe recipe : recipes) {
      part(recipe);
    }
  }

  /** The finished part. It’s made when somebody asks for the first time. */
  private Object part(Recipe recipe) {
    if (parts.containsKey(recipe.name())) {
      return parts.get(recipe.name());
    }
    if (making.contains(recipe.name())) {
      throw new SproutException("These parts wait for each other: " + String.join(" -> ", making) + " -> " + recipe.name());
    }
    making.add(recipe.name());
    List<Object> values = new ArrayList<>();
    for (Parameter need : recipe.needs()) {
      values.add(valueFor(need));
    }
    Object real = recipe.maker().apply(values);
    making.removeLast();
    callAll(OnStart.class, real);
    running.push(real);
    parts.put(recipe.name(), StandIn.around(real, diary));
    return parts.get(recipe.name());
  }

  private Object valueFor(Parameter need) {
    if (need.getType() == List.class) {
      return fitting(Mirror.inside(need)).stream().map(this::part).toList();
    }
    return get(need.getType());
  }

  private List<Recipe> fitting(Class<?> type) {
    return recipes.stream().filter(recipe -> type.isAssignableFrom(recipe.type())).toList();
  }

  /** The finished parts by their names, in the order in which they were made. */
  Map<String, Object> parts() {
    return parts;
  }

  /** The part of this type. */
  Object get(Class<?> type) {
    List<Recipe> fitting = fitting(type);
    if (fitting.size() > 1) {
      List<Recipe> preferred = fitting.stream().filter(recipe -> recipe.type().isAnnotationPresent(Preferred.class)).toList();
      fitting = preferred.size() == 1 ? preferred : fitting;
    }
    if (fitting.size() == 1) {
      return part(fitting.getFirst());
    }
    String who = making.isEmpty() ? "Somebody" : making.getLast();
    if (fitting.isEmpty()) {
      throw new SproutException(who + " needs a part of the type " + type.getSimpleName() + ", and nobody makes one. Is a label missing?");
    }
    throw new SproutException(who + " needs one " + type.getSimpleName() + ", but several fit: " + String.join(", ", fitting.stream().map(Recipe::name).toList()) + ". Mark one of them @Preferred.");
  }

  /** Lets every part tidy up. The last one goes first. */
  void stop() {
    while (!running.isEmpty()) {
      callAll(OnStop.class, running.pop());
    }
  }

  private void callAll(Class<? extends Annotation> label, Object on) {
    for (Method method : on.getClass().getDeclaredMethods()) {
      if (method.isAnnotationPresent(label)) {
        Mirror.call(method, on, List.of());
      }
    }
  }

  Diary diary() {
    return diary;
  }
}
`,
  'StandIn.java': `/** Looks like a part, and gets every call before the part does. */
class StandIn implements InvocationHandler {
  private final Object real;
  private final Diary diary;

  private StandIn(Object real, Diary diary) {
    this.real = real;
    this.diary = diary;
  }

  /** A stand-in, if one of the methods has the label @Logged. Otherwise the part itself. */
  static Object around(Object real, Diary diary) {
    Class<?> type = real.getClass();
    for (Method method : type.getDeclaredMethods()) {
      if (method.isAnnotationPresent(Logged.class)) {
        return Proxy.newProxyInstance(type.getClassLoader(), type.getInterfaces(), new StandIn(real, diary));
      }
    }
    return real;
  }

  /** Runs for every call. \`given\` is null if the method takes no values. */
  @Override
  public Object invoke(Object me, Method method, Object[] given) {
    List<Object> values = given == null ? List.of() : Arrays.asList(given);
    if (!Mirror.same(method, real.getClass()).isAnnotationPresent(Logged.class)) {
      return Mirror.call(method, real, values);
    }
    try {
      Object result = Mirror.call(method, real, values);
      diary.gave(method.getName(), values, result);
      return result;
    } catch (RuntimeException e) {
      diary.failed(method.getName(), values, e);
      throw e;
    }
  }
}
`,
}
