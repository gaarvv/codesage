// The build of module 4: a container that makes objects and connects them, as Spring does.
import { asks, careful, step, tidy, works } from '../../../checks.js'
import { file } from '../parts.js'
import { GIVEN, SOLUTION, START } from './java.js'
import page from './page.js'

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const list = words => (words.length ? words.map(w => `“${w}”`).join(', ') : 'nothing')
const recipes = (name, app, look) => asks(name, [`GET /api/apps/${app}/recipes`, { that: ({ body }) => look(body) }])
/** Grows an app, and looks at the report. An app that should work and didn't says why. */
const grows = (name, app, look) => asks(name, [`POST /api/apps/${app}/run`, { that: ({ body }) => (body.problem ? `Sprout couldn’t start “${app}”: ${body.problem}` : look(body)) }])
const says = (name, app, what, want) => grows(name, app, body => (same(body[what], want) ? null : `“${app}” should say ${list(want)}, but it said ${list(body[what])}.`))
/** An app that can't start, and has to say why. */
const refuses = (name, app, ...hints) => asks(name, [`POST /api/apps/${app}/run`, { that: ({ body }) => (!body.problem ? `“${app}” can’t work, so Sprout should refuse to start it.` : hints.every(([, look]) => look.test(body.problem)) ? null : `The message for “${app}” should name ${hints.filter(([, look]) => !look.test(body.problem)).map(([h]) => h).join(' and ')}. It was “${body.problem}”.`) }])
const named = word => [word, new RegExp(`\\b${word}\\b`, 'i')]
const THEIRS = /\b(Barista|CoffeeMachine|Water|Till|Payment|Cash|Card|Oven|Baker|Stage|Light|Purse|Account|Hen|Egg|Piano|Antenna|Day)\b/

export default {
  page,
  intro: '`@Service`, a constructor, and everything is connected. It feels like magic, and today you take it apart. You write Sprout: a container that finds the parts of an app, makes each of them once, and gives everybody what they need. It’s how Spring works inside, in about a hundred lines. Eight small apps are waiting for it, and three of them are broken.',
  steps: [
    'Write the recipes. The `Container` gets the classes of an app. For each one with `@Part`, keep a `Recipe`: the name comes from `Mirror.nameOf(type)`, and what it needs are the parameters of its constructor.',
    'Make the parts. `start()` makes one object for every recipe. What a part needs is made first, and nobody gets a second one of anything. `parts()` holds them in the order in which they were made, and `get(type)` finds one. Now the café opens.',
    'Promises. If a part needs a `Payment`, any part that implements it will do. If several fit, take the one with `@Preferred`. For a `List<Payment>`, give it all of them. If none fits, or one can’t be chosen, throw a `SproutException` that says who needs what.',
    'Circles. On the farm, the hen needs the egg, and the egg needs the hen. Notice it before Java runs out of stack, and name the whole way in the message: `hen -> egg -> hen`.',
    'Methods that make parts. In the bakery, a method with `@Make` makes the oven. It becomes a recipe as well: the method gives the name, what it returns is the type, and its parameters are what it needs.',
    'Start and stop. When a part is ready, call its method with `@OnStart`, before anybody else gets the part. `stop()` calls the methods with `@OnStop`, and whoever was made last goes first.',
    'Stand-ins. If a part has a method with `@Logged`, don’t hand out the part itself, but a `StandIn` that looks the same. It writes every call of such a method into the diary, whether it worked or failed, and passes on what came out.',
  ],
  tips: [
    '`type.isAnnotationPresent(Part.class)` asks for the label. `type.getDeclaredConstructors()[0]` is the constructor, and `List.of(constructor.getParameters())` are its needs. The maker is a lambda: `values -> Mirror.make(constructor, values)`. It doesn’t run yet. It only knows how.',
    'Write one method, `part(recipe)`, that gives you the finished part. Is it in the map already? Then return it. If not, get a value for each need, and that’s where the method calls itself. Then run the maker, put the result into the map, and return it. A `LinkedHashMap` keeps the order. `start()` only has to call `part` for every recipe.',
    '`type.isAssignableFrom(recipe.type())` is true if a part of that kind fits. Collect all that fit, and then look at how many there are. A need is a list if `need.getType() == List.class`, and `Mirror.inside(need)` tells you of what.',
    'Keep a list of the names that you’re making right now. Add a name before you look for its needs, and take it off when the part is done. If you’re asked to make something that’s on that list, you’ve found a circle, and the list is the way.',
    'After the recipe of a class, go through `type.getDeclaredMethods()`. For a method you need an object to call it on: the finished part of that class. So the maker is `values -> Mirror.call(method, part(recipe), values)`.',
    'One small method helps twice: `callAll(label, object)` goes through the methods of an object, and calls those with that label. For the way back, a stack is just right: `push` when a part is made, `pop` until it’s empty.',
    '`Proxy.newProxyInstance(type.getClassLoader(), type.getInterfaces(), new StandIn(real, diary))` makes the stand-in. From then on, every call ends up in `invoke`. The label stands on the class and not on the interface, so ask `Mirror.same(method, real.getClass())`.',
  ],
  given: GIVEN,
  adds: START,
  solution: SOLUTION,
  checks: [
    ...step(1,
      ...works(
        recipes('Every class with @Part gets a recipe', 'cafe', body => { const names = body.map(r => r.name).toSorted(); const want = ['barista', 'beans', 'coffeeMachine', 'grinder', 'water']; return same(names, want) ? null : `The café should have the recipes ${list(want)}, but there are ${list(names)}.` }),
        recipes('A recipe knows what its part needs', 'cafe', body => { const { needs } = body.find(r => r.type === 'CoffeeMachine') ?? { needs: [] }; return same(needs, ['Water', 'Grinder']) ? null : `The coffee machine needs “Water” and “Grinder”, in this order. Your recipe says ${list(needs)}.` }),
      ),
      ...careful(recipes('Classes without the label are left alone', 'radio', body => (same(body.map(r => r.name), ['radio']) ? null : `Only the radio has the label @Part, but there are recipes for ${list(body.map(r => r.name))}.`))),
    ),
    ...step(2,
      ...works(
        grows('The café opens', 'cafe', ({ said }) => (same(said.slice(0, 2), ['Espresso from fresh arabica', 'Espresso from fresh arabica']) ? null : `The barista should make two espressos, but said ${list(said)}.`)),
        grows('What a part needs is made first', 'cafe', ({ parts }) => { const names = parts.map(p => p.name); const early = parts.find((p, i) => p.has.some(n => names.indexOf(n) > i)); return early ? `${early.name} was made before ${early.has.find(n => names.indexOf(n) > names.indexOf(early.name))}, which it needs.` : names.length === 5 ? null : `The café has 5 parts, but parts() holds ${names.length}.` }),
      ),
      ...careful(grows('There’s one water for the whole café', 'cafe', ({ said }) => (said[2] === 'Water left: 6' ? null : `The machine took 4 of 10 cups, so the barista should see 6 left, but said “${said[2]}”. Do they have the same water?`))),
    ),
    ...step(3,
      ...works(
        grows('The till gets the preferred payment', 'kiosk', ({ said }) => (said[0] === '250 cents in coins' ? null : `Cash has the label @Preferred, so the till should take “250 cents in coins”, and not “${said[0]}”.`)),
        grows('A list holds everyone who fits', 'kiosk', ({ said }) => (['We take cards and coins', 'We take coins and cards'].includes(said[1]) ? null : `The list of payments should hold cards and coins, but the till said “${said[1]}”.`)),
      ),
      ...careful(
        refuses('If nobody makes it, Sprout says who needs what', 'radio', named('radio'), named('Antenna')),
        refuses('If two fit, Sprout doesn’t guess', 'concert', named('Piano'), named('grand'), named('upright')),
      ),
    ),
    ...step(4,
      ...works(refuses('A circle is found, and shown', 'farm', ['the way “hen -> egg -> hen”', /hen\W+egg\W+hen/i])),
      ...careful(grows('Two parts that need the same aren’t a circle', 'theatre', ({ parts }) => (parts.length === 4 ? null : `The theatre has 4 parts, but parts() holds ${parts.length}.`))),
    ),
    ...step(5,
      ...works(
        recipes('A method with @Make is a recipe', 'bakery', body => { const oven = body.find(r => r.name === 'oven'); return !oven ? 'There’s no recipe called “oven”, although the workshop has a method with that name.' : oven.type === 'Oven' && same(oven.needs, ['Gas']) ? null : `The recipe “oven” should give an “Oven” and need “Gas”, but it gives “${oven.type}” and needs ${list(oven.needs)}.` }),
        grows('The baker has bread', 'bakery', ({ said }) => (same(said.slice(0, 2), ['It’s 05:30', 'Bread at 220 degrees, number 1']) ? null : `The baker should say “It’s 05:30” and “Bread at 220 degrees, number 1”, but said ${list(said)}.`)),
      ),
      ...careful(grows('The method runs once, for both who need an oven', 'bakery', ({ said }) => (said[2] === 'Rolls at 220 degrees, number 2' ? null : `The rolls should be number 2 from the same oven, but the helper said “${said[2]}”.`))),
    ),
    ...step(6,
      ...works(
        says('Everybody is ready before the show', 'theatre', 'said', ['The light goes on', 'The curtain opens', 'The show goes on']),
        says('And at the end, the last one goes first', 'theatre', 'afterwards', ['The actors bow', 'The curtain falls', 'The light goes off']),
      ),
      ...careful(says('Parts without such methods just run', 'kiosk', 'afterwards', [])),
    ),
    ...step(7,
      ...works(
        grows('Every payment is in the diary', 'purse', ({ diary }) => (diary.includes('pay(250) gave 750') ? null : `The diary should hold the line “pay(250) gave 750”, but it holds ${list(diary)}.`)),
        grows('A payment that failed is in there as well', 'purse', ({ diary }) => (diary.includes('pay(9000) failed: Not enough money') ? null : `The diary should hold the line “pay(9000) failed: Not enough money”, but it holds ${list(diary)}.`)),
      ),
      ...careful(
        says('The shopper doesn’t notice', 'purse', 'said', ['After the apples: 750', 'No bicycle: Not enough money', 'After two ice creams: 550', 'Left: 550']),
        grows('Methods without the label aren’t written down', 'purse', ({ diary }) => (diary.length === 2 ? null : `Only two lines belong in the diary, but it holds ${list(diary)}.`)),
        grows('Only parts with such a method get a stand-in', 'cafe', ({ parts }) => { const odd = parts.find(p => p.standIn); return odd ? `No method of ${odd.name} has the label @Logged, so nobody has to stand in front of it.` : null }),
      ),
    ),
    ...tidy(
      ['Sprout has never heard of a café', (_, files) => !THEIRS.test(`${files['Container.java'] ?? ''}${files['StandIn.java'] ?? ''}`), 'Your container shouldn’t name any class of the example apps. It has to work for apps that nobody has written yet.'],
      ['Every part is made in one place', (_, files) => (files['Container.java'] ?? '').split('.maker()').length <= 2, 'Making a part, remembering it and starting it belong together, in one method. Everybody else asks that method.'],
      ['The container leaves the clumsy part to the mirror', (_, files) => !/newInstance|\.invoke\(/.test(files['Container.java'] ?? ''), '`Mirror.make` and `Mirror.call` already deal with everything that can go wrong there.'],
    ),
  ],
  hints: [
    'Look at the page after each step. First there are seeds in the soil, which are your recipes. When `start()` works, they grow, and each leaf stands above the ones that it needs.',
    'If the page says that the container threw an exception, look at the first line of the trace that names `Container.java`. If it’s a `StackOverflowError`, you’ve met the farm: that’s step 4.',
    'If a value has the wrong type, look at the order. The maker wants exactly one value for each need, in the order of `recipe.needs()`.',
  ],
  takeaway: 'Recipes, objects, a map, and a stand-in where something should happen around a call. That’s Spring. The next time it refuses to start, you’ll know what it was doing at that moment, because you’ve written it yourself.',
  ideas: [
    'At home, find the classes yourself, as Spring does: go through the folder `target/classes` with `Files.walk`, turn each path into a name, and load it with `Class.forName`. It’s called component scanning.',
    'Add settings: a label `@Setting("oven.heat")` in front of a parameter, and a file with one line for each. Your container turns the text into an `int` if the parameter wants one.',
    'Write a label of your own with a stand-in that does something: `@Once` remembers the answer for the same values, or `@Slowly` warns if a call takes longer than a second.',
  ],
  interview: [
    ['What is dependency injection, and what is it good for?', 'A class says in its constructor what it needs, and somebody else brings it. So the class doesn’t know who makes its parts, or which kind it gets. You can give it another kind of payment, or a fake one in a test, without touching it.'],
    ['What does Spring do when an app starts?', 'It looks for classes with labels like @Component, and for @Bean methods, and writes a definition for each. Then it makes the beans, each after those it needs. It calls @PostConstruct, puts a proxy in front where one is needed, and in the end it opens the port.'],
    ['How does Spring deal with two beans that need each other?', 'With constructors it can’t: neither can be made first, so the app doesn’t start, and shows the circle. @Lazy or setters get around it, but mostly the circle says that something should move into a third class.'],
    ['Why does @Transactional do nothing if a method of the same class calls it?', 'The work around the method is done by a proxy that stands in front of the bean. A call from outside goes through it. When the bean calls its own method, it goes there directly, and the proxy never sees it. The way out is to move the method into another bean.'],
    ['What’s the difference between a JDK proxy and CGLIB?', 'A JDK proxy implements the interfaces of a class, so it can only be used through them. CGLIB writes a subclass while the app runs, so it works without an interface, but not for final classes and methods. Spring Boot uses subclasses unless you tell it otherwise.'],
    ['Isn’t reflection slow, and dangerous?', 'It’s slower than a normal call, but Spring uses it mostly once, at the start. It also gives up what the compiler checks for you: a wrong name only shows up while the program runs. That’s why it belongs into frameworks, behind a small class like your Mirror, and not into your business code.'],
  ],
  home: [file('SproutTest.java', `class SproutTest {

  private static Container grow(String id) {
    Container container = new Container(Examples.find(id).classes());
    container.start();
    return container;
  }

  private static List<String> run(String id) {
    return ((Day) grow(id).get(Examples.find(id).day())).run();
  }

  @Test
  void onlyLabelledClassesBecomeParts() {
    assertEquals(Set.of("barista", "coffeeMachine", "water", "grinder", "beans"), grow("cafe").parts().keySet());
  }

  @Test
  void everybodySharesTheSamePart() {
    assertEquals("Water left: 6", run("cafe").getLast());
  }

  @Test
  void thePreferredOneIsChosen() {
    assertEquals("250 cents in coins", run("kiosk").getFirst());
  }

  @Test
  void aCircleIsShown() {
    SproutException e = assertThrows(SproutException.class, () -> grow("farm"));
    assertTrue(e.getMessage().contains("hen -> egg -> hen"));
  }

  @Test
  void whoeverWasMadeLastStopsFirst() {
    Container theatre = grow("theatre");
    List<String> lines = ((Day) theatre.get(Show.class)).run();
    theatre.stop();
    assertEquals(List.of("The actors bow", "The curtain falls", "The light goes off"), lines.subList(3, 6));
  }

  @Test
  void aStandInKeepsTheDiary() {
    Container purse = grow("purse");
    ((Day) purse.get(Shopper.class)).run();
    assertEquals(List.of("pay(250) gave 750", "pay(9000) failed: Not enough money"), purse.diary().lines());
  }
}
`)],
}
