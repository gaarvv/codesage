// Module 4: refusing bad requests, and one shape for every error.
import { ask, asks, careful, gives, status, tidy, works } from '../../checks.js'
import { travel } from '../../film.js'
import { file } from './parts.js'
import m3 from './m3.js'

const GROUP = { leader: 'Ines', travellers: [{ name: 'Ada', age: 34 }, { name: 'Bo', age: 9 }] }
const group = change => ({ send: { ...GROUP, ...change }, status: 400 })

const lessons = {
  'spring-nested': {
    mode: 'write',
    story: 'A school wants to book for thirty children at once. Your rules check the teacher’s name, and wave through a list of nameless children aged minus four.',
    learn: [
      'Rules on a record are checked when it’s marked `@Valid`. But Spring doesn’t look **inside** lists by itself.',
      'Write `List<@Valid Traveller>` and every item in the list is checked too.',
      'The list itself can have rules as well: `@NotEmpty` for at least one item, `@Size(min = 2, max = 9)` for how many.',
      'One bad item is enough to refuse the whole request.',
    ],
    example: `record Dish(@NotBlank String name, @Min(1) int count) {}

record Meal(@NotBlank String table,
            @NotEmpty List<@Valid Dish> dishes) {}

@RestController
class MealController {

  @PostMapping("/meals")
  @ResponseStatus(HttpStatus.CREATED)
  String order(@Valid @RequestBody Meal meal) {
    return meal.table() + " ordered " + meal.dishes().size();
  }
}`,
    visual: travel(['browser', 'the checks', 'order()'],
      [11, 0, '{ table, dishes: [soup ×2, "" ×1] }', 'A table orders two dishes, and one of them has no name.'],
      [3, 1, 'table ✓', '`@Valid` on the parameter starts the checks. The table has a name.'],
      [4, 1, 'dishes: 2 ✓', 'The list isn’t empty, so that’s fine too.'],
      [[1, 4], 1, 'dishes[1].name ✗', '`List<@Valid Dish>` says: look at each dish as well. The second one breaks `@NotBlank`.', { tone: 'bad' }],
      [11, 0, '400', 'The request is refused, and `order()` never runs.', { tone: 'bad' }],
    ),
    task: 'Handle `POST /groups` with `{ leader, travellers: [{ name, age }] }`. The leader and every name must not be blank, ages go from 0 to 120, and a group has 2 to 9 travellers. Answer 201 with the number of travellers.',
    starter: `record Traveller(String name, int age) {}

record Group(String leader, List<Traveller> travellers) {}

@RestController
class GroupController {

  @PostMapping("/groups")
  @ResponseStatus(HttpStatus.CREATED)
  int add(@RequestBody Group group) {
    return group.travellers().size();
  }
}
`,
    solution: `record Traveller(@NotBlank String name, @Min(0) @Max(120) int age) {}

record Group(@NotBlank String leader, @NotNull @Size(min = 2, max = 9) List<@Valid Traveller> travellers) {}

@RestController
class GroupController {

  @PostMapping("/groups")
  @ResponseStatus(HttpStatus.CREATED)
  int add(@Valid @RequestBody Group group) {
    return group.travellers().size();
  }
}
`,
    tests: [
      asks('A good group is accepted', ['POST /groups', { send: GROUP, status: 201, body: 2 }]),
      asks('No leader is a 400', ['POST /groups', group({ leader: ' ' })]),
      asks('A traveller without a name is a 400', ['POST /groups', group({ travellers: [{ name: 'Ada', age: 34 }, { name: '', age: 9 }] })]),
      asks('An age of -4 or 121 is a 400', ['POST /groups', group({ travellers: [{ name: 'Ada', age: -4 }, { name: 'Bo', age: 9 }] })], ['POST /groups', group({ travellers: [{ name: 'Ada', age: 121 }, { name: 'Bo', age: 9 }] })]),
      asks('One traveller is too few, ten are too many', ['POST /groups', group({ travellers: [{ name: 'Ada', age: 34 }] })], ['POST /groups', group({ travellers: Array.from({ length: 10 }, (_, i) => ({ name: `T${i}`, age: 20 })) })]),
      asks('Leaving the list out is a 400', ['POST /groups', { send: { leader: 'Ines' }, status: 400 }]),
    ],
    hints: ['Nothing is checked until the parameter says so: `@Valid @RequestBody Group group`.', 'For the items: `List<@Valid Traveller> travellers`. For the list itself: `@Size(min = 2, max = 9)` in front of it.', '`@Size` lets a missing list pass. Add `@NotNull` as well.'],
    takeaway: 'Almost every rule lets `null` through, except `@NotNull`, `@NotBlank` and `@NotEmpty`. If something must be there, say so.',
  },

  'spring-exceptions': {
    mode: 'write',
    story: 'The log says `IllegalStateException`, eleven times this morning. Which rule was broken? Nobody knows. An error with its own name would have told you.',
    learn: [
      'An exception is a class. Make your own by extending `RuntimeException`, and pass a message to `super(…)`.',
      'Give it the facts, and let it build the sentence: `new GateClosedException("7B")` reads better than a long text at every `throw`.',
      '`@ResponseStatus(HttpStatus.CONFLICT)` above the class says which status Spring should answer with if nobody catches it.',
      '**409 Conflict** means: your request is fine, but it doesn’t fit how things are right now.',
    ],
    example: `@ResponseStatus(HttpStatus.CONFLICT)
class GateClosedException extends RuntimeException {
  GateClosedException(String gate, int minutesAgo) {
    super("Gate " + gate + " closed " + minutesAgo + " minutes ago");
  }
}

@Service
class GateService {
  String enter(String gate, int minutesToDeparture) {
    if (minutesToDeparture < 10) {
      throw new GateClosedException(gate, 10 - minutesToDeparture);
    }
    return "Welcome aboard";
  }
}`,
    visual: travel(['enter()', 'GateClosedException', 'Spring', 'browser'],
      [10, 0, 'gate 7B, 6 minutes left', 'Somebody comes running, with 6 minutes to go.'],
      [[11, 12], 0, '6 < 10', 'That’s too late, so the method can’t do what was asked.', { tone: 'bad' }],
      [[3, 4], 1, 'Gate 7B closed 4 minutes ago', 'The exception gets the facts, and writes the message itself.'],
      [12, 2, 'thrown', '`throw` leaves the method at once. The welcome is never returned.'],
      [1, 3, '409', 'Nobody catches it, so Spring looks at the label on the class, and answers 409.', { tone: 'bad' }],
    ),
    task: 'Write `NotEnoughSeatsException`, which answers 409. Its message is like `You asked for 5 seats, but only 3 are left`. Throw it in `take` when there are too few seats. Otherwise take them, and return how many are left.',
    starter: `class NotEnoughSeatsException {

}

@Service
class SeatService {
  private int left = 3;

  int take(int seats) {
    left = left - seats;
    return left;
  }
}
`,
    solution: `@ResponseStatus(HttpStatus.CONFLICT)
class NotEnoughSeatsException extends RuntimeException {
  NotEnoughSeatsException(int wanted, int left) {
    super("You asked for " + wanted + " seats, but only " + left + " are left");
  }
}

@Service
class SeatService {
  private int left = 3;

  int take(int seats) {
    if (seats > left) {
      throw new NotEnoughSeatsException(seats, left);
    }
    left = left - seats;
    return left;
  }
}
`,
    given: [file('SeatController.java', `@RestController
class SeatController {
  private final SeatService seats;

  SeatController(SeatService seats) {
    this.seats = seats;
  }

  @PostMapping("/seats")
  int take(@RequestParam int count) {
    return seats.take(count);
  }

  // Only here so that you can read the message.
  @PostMapping("/seats/why")
  String why(@RequestParam int count) {
    try {
      return "taken, " + seats.take(count) + " left";
    } catch (RuntimeException e) {
      return e.getClass().getSimpleName() + ": " + e.getMessage();
    }
  }
}
`)],
    tests: [
      asks('Taking 2 of 3 seats leaves 1', ['POST /seats?count=2', { body: 1 }]),
      asks('Taking all 3 is fine', ['POST /seats?count=3', { body: 0 }]),
      asks('Taking 5 is a 409', ['POST /seats?count=5', { status: 409 }]),
      asks('The message says what happened', ['POST /seats/why?count=5', { body: 'NotEnoughSeatsException: You asked for 5 seats, but only 3 are left' }]),
      asks('A refused request takes nothing', ['POST /seats?count=5', { status: 409 }], ['POST /seats?count=3', { body: 0 }]),
    ],
    hints: ['Start with `class NotEnoughSeatsException extends RuntimeException`, and put `@ResponseStatus(HttpStatus.CONFLICT)` above it.', 'Its constructor takes both numbers: `NotEnoughSeatsException(int wanted, int left)`. Build the message inside `super( … )`.', 'In `take`, check first: `if (seats > left) { throw new NotEnoughSeatsException(seats, left); }`. Only then change `left`.'],
    takeaway: 'Check first, change after. If you throw before anything has changed, there’s nothing to clean up.',
  },

  'spring-problems': {
    mode: 'write',
    story: 'Somebody fills in the form, gets “400”, fixes one thing, gets “400” again. After the fourth try they buy a bus ticket.',
    learn: [
      'When `@Valid` finds something wrong, Spring throws a `MethodArgumentNotValidException`. You can catch it in your `@RestControllerAdvice`, like any other.',
      'It carries the whole list: `e.getBindingResult().getFieldErrors()`. Each error has `getField()` and `getDefaultMessage()`.',
      'Collect them in a `Map` from field to message, and the app can show each message next to its field.',
      'Write your own words with `message`: `@Min(value = 1, message = "choose at least 1 seat")`.',
    ],
    example: `record Review(@NotBlank(message = "please write something") String text,
              @Min(1) @Max(5) int stars) {}

@RestController
class ReviewController {
  @PostMapping("/reviews")
  String add(@Valid @RequestBody Review review) {
    return "Thank you!";
  }
}

@RestControllerAdvice
class FormErrors {

  @ExceptionHandler
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  Map<String, String> invalid(MethodArgumentNotValidException e) {
    Map<String, String> fields = new TreeMap<>();
    for (FieldError error : e.getBindingResult().getFieldErrors()) {
      fields.put(error.getField(), error.getDefaultMessage());
    }
    return fields;
  }
}`,
    visual: travel(['browser', 'the checks', 'FormErrors'],
      [7, 0, '{ "text": "", "stars": 9 }', 'Two things are wrong with this review.'],
      [[1, 2], 1, 'text ✗ stars ✗', 'All rules are checked, not only up to the first mistake.', { tone: 'bad' }],
      [17, 2, 'MethodArgumentNotValidException', 'The exception lands here, with both errors inside.'],
      [[18, 21], 2, '{ stars: …, text: … }', 'One after the other goes into the map: the field’s name, and what’s wrong with it.'],
      [[16, 22], 0, '400 { "stars": "must be less than or equal to 5", "text": "please write something" }', 'Both problems, in one answer.', { tone: 'good' }],
    ),
    task: 'Answer 400 with `{ "error": "Please check your order", "fields": { … } }` when an order breaks the rules. A blank `email` says `we need your email`, and fewer than 1 seat says `choose at least 1 seat`.',
    starter: `record NewOrder(@NotBlank String email, @Min(1) int seats) {}

record Problem(String error, Map<String, String> fields) {}

@RestController
class OrderController {
  @PostMapping("/orders")
  @ResponseStatus(HttpStatus.CREATED)
  String add(@Valid @RequestBody NewOrder order) {
    return "Thank you!";
  }
}

@RestControllerAdvice
class ApiErrors {

}
`,
    solution: `record NewOrder(@NotBlank(message = "we need your email") String email,
                @Min(value = 1, message = "choose at least 1 seat") int seats) {}

record Problem(String error, Map<String, String> fields) {}

@RestController
class OrderController {
  @PostMapping("/orders")
  @ResponseStatus(HttpStatus.CREATED)
  String add(@Valid @RequestBody NewOrder order) {
    return "Thank you!";
  }
}

@RestControllerAdvice
class ApiErrors {

  @ExceptionHandler
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  Problem invalid(MethodArgumentNotValidException e) {
    Map<String, String> fields = new TreeMap<>();
    for (FieldError error : e.getBindingResult().getFieldErrors()) {
      fields.put(error.getField(), error.getDefaultMessage());
    }
    return new Problem("Please check your order", fields);
  }
}
`,
    tests: [
      asks('A good order still works', ['POST /orders', { send: { email: 'ada@example.com', seats: 2 }, status: 201, body: 'Thank you!' }]),
      asks('One problem is listed', ['POST /orders', { send: { email: 'ada@example.com', seats: 0 }, status: 400, body: { error: 'Please check your order', fields: { seats: 'choose at least 1 seat' } } }]),
      asks('Two problems come back together', ['POST /orders', { send: { email: '', seats: 0 }, status: 400, body: { error: 'Please check your order', fields: { email: 'we need your email', seats: 'choose at least 1 seat' } } }]),
    ],
    hints: ['The words go into the rules: `@NotBlank(message = "we need your email")` and `@Min(value = 1, message = "choose at least 1 seat")`.', 'The handler is like the one in the example, but it returns a `Problem`.', 'End it with `return new Problem("Please check your order", fields);`. Both `@ExceptionHandler` and `@ResponseStatus(HttpStatus.BAD_REQUEST)` go above it.'],
    takeaway: 'A good error tells people what to change, for everything at once. It costs you ten lines, once.',
  },
}

const before = m3.build.solution
const solution = {
  ...before,
  'NewTrip.java': `record NewTrip(
    @NotBlank String from,
    @NotBlank String to,
    @Min(1) @Max(9) int zones,
    @Min(1) @Max(500) int seats) {}
`,
  'Traveller.java': 'record Traveller(@NotBlank String name, @Min(0) @Max(120) int age) {}\n',
  'QuoteRequest.java': 'record QuoteRequest(@NotEmpty @Size(max = 10) List<@Valid Traveller> travellers) {}\n',
  'TripNotFoundException.java': `class TripNotFoundException extends RuntimeException {
  TripNotFoundException(int id) {
    super("No trip with number " + id);
  }
}
`,
  'Problem.java': '/** Every error of this API looks like this. */\nrecord Problem(String error, Map<String, String> fields) {}\n',
  'ApiErrors.java': `@RestControllerAdvice
class ApiErrors {

  @ExceptionHandler
  @ResponseStatus(HttpStatus.NOT_FOUND)
  Problem missing(TripNotFoundException e) {
    return new Problem(e.getMessage(), Map.of());
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  Problem wrong(IllegalArgumentException e) {
    return new Problem(e.getMessage(), Map.of());
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  Problem invalid(MethodArgumentNotValidException e) {
    Map<String, String> fields = new TreeMap<>();
    for (FieldError error : e.getBindingResult().getFieldErrors()) {
      fields.put(error.getField(), error.getDefaultMessage());
    }
    return new Problem("Please check what you sent.", fields);
  }
}
`,
  'TripService.java': before['TripService.java']
    .replace('  Optional<Trip> find(int id) {\n    return Optional.ofNullable(trips.get(id));\n  }', '  Trip find(int id) {\n    return Optional.ofNullable(trips.get(id)).orElseThrow(() -> new TripNotFoundException(id));\n  }')
    .replace('  Trip add(NewTrip sent) {\n', '  Trip add(NewTrip sent) {\n    if (sent.from().equalsIgnoreCase(sent.to())) {\n      throw new IllegalArgumentException("A trip has to go somewhere else.");\n    }\n'),
  'TripController.java': before['TripController.java']
    .replace('return find(id);', 'return trips.find(id);')
    .replace('add(@RequestBody', 'add(@Valid @RequestBody')
    .replace('trips.cancel(find(id))', 'trips.cancel(trips.find(id))')
    .replace('fares.quote(find(id).zones(), ages);\n  }', `fares.quote(trips.find(id).zones(), ages);
  }

  @PostMapping("/{id}/quote")
  Quote quote(@PathVariable int id, @Valid @RequestBody QuoteRequest request) {
    List<Integer> ages = request.travellers().stream().map(Traveller::age).toList();
    return fares.quote(trips.find(id).zones(), ages);
  }`)
    .replace(/\n {2}private Trip find[\s\S]*?\n {2}\}\n/, ''),
}

const TRIP = { from: 'Calder', to: 'Lakeside', zones: 1, seats: 60 }
const trip = (change, field) => ['POST /trips', { send: { ...TRIP, ...change }, status: 400, that: r => (field && typeof r.body?.fields?.[field] !== 'string' ? `"fields" should say what’s wrong with ${field}` : null) }]
const people = (...ages) => ({ travellers: ages.map((age, i) => ({ name: `Traveller ${i + 1}`, age })) })

const build = {
  intro: 'Your API believes anything: trips from nowhere to nowhere, with minus twenty seats. Today it learns to say no, and to say why.',
  steps: [
    'Put rules on `NewTrip`: `from` and `to` must not be blank, zones go from 1 to 9, and seats from 1 to 500. Then let the controller check them.',
    'Every error looks like a `Problem`: `{ "error": "…", "fields": { … } }`. Write the handlers in `ApiErrors`. When a request breaks the rules, `fields` says what’s wrong with each field. For all other errors it’s empty.',
    'Write a `TripNotFoundException` and let `TripService.find` throw it. The answer is a 404 with the error `No trip with number 99`.',
    'A trip from Calder to Calder is a 400, whatever the capitals. So is a quote for nobody, or for an age below 0: your `IllegalArgumentException`s are waiting to be handled.',
    'Handle `POST /trips/{id}/quote` with `{ "travellers": [{ "name": "Ada", "age": 40 }] }`. It takes 1 to 10 travellers, each with a name and an age from 0 to 120. The answer is a quote, as before.',
  ],
  adds: {
    'Problem.java': solution['Problem.java'],
    'Traveller.java': 'record Traveller(String name, int age) {}\n',
    'QuoteRequest.java': 'record QuoteRequest(List<Traveller> travellers) {}\n',
    'TripNotFoundException.java': '',
    'ApiErrors.java': '@RestControllerAdvice\nclass ApiErrors {\n\n}\n',
  },
  solution,
  checks: [
    ...works(
      asks('A good trip is still accepted', ['POST /trips', { send: TRIP, status: 201, has: { id: 4, to: 'Lakeside' } }]),
      asks('A trip without a start is refused', trip({ from: '' }, 'from')),
      asks('Two mistakes come back together', trip({ to: ' ', seats: 0 }, 'to'), trip({ to: ' ', seats: 0 }, 'seats')),
      asks('An unknown trip explains itself', ['GET /trips/99', { status: 404, body: { error: 'No trip with number 99', fields: {} } }]),
      asks('A quote for named travellers', ['POST /trips/1/quote', { send: people(40, 10), body: { zones: 2, people: 2, total: 15 } }]),
      asks('A traveller without a name is refused', ['POST /trips/1/quote', { send: { travellers: [{ name: '', age: 30 }] }, status: 400 }]),
    ),
    ...careful(
      asks('Zones and seats have limits', trip({ zones: 0 }, 'zones'), trip({ zones: 10 }, 'zones'), trip({ seats: 501 }, 'seats')),
      asks('A trip to where you already are is refused', ['POST /trips', { send: { ...TRIP, to: 'CALDER' }, status: 400, that: r => (r.body?.error && r.body.fields ? null : 'The answer should be a Problem, with "error" and "fields"') }]),
      asks('A refused trip isn’t kept', trip({ zones: 0 }), ['GET /trips', { that: r => (r.body.length === 3 ? null : `There should still be 3 trips, but there are ${r.body.length}`) }]),
      asks('Nobody, or eleven people, is refused', ['POST /trips/1/quote', { send: people(), status: 400 }], ['POST /trips/1/quote', { send: people(...Array(11).fill(30)), status: 400 }]),
      asks('Ages must make sense', ['POST /trips/1/quote', { send: people(-1), status: 400 }], ['POST /trips/1/quote', { send: people(121), status: 400 }], ['GET /trips/1/quote?ages=-1', { status: 400 }]),
      asks('A quote for an unknown trip is a 404', ['POST /trips/99/quote', { send: people(30), status: 404, has: { error: 'No trip with number 99' } }], ['GET /trips/99/quote?ages=30', { status: 404 }]),
      asks('The old quote still works', ['GET /trips/1/quote?ages=40,10', { body: { zones: 2, people: 2, total: 15 } }], ['GET /trips/1/quote?ages=', { status: 400, that: r => (r.body?.fields ? null : 'The answer should be a Problem, with "error" and "fields"') }]),
    ),
    ...tidy(
      ['All errors are handled in one class', code => (code.match(/@RestControllerAdvice/g) ?? []).length === 1 && !/\btry\s*\{/.test(code), 'Let exceptions fly, and catch them only in `ApiErrors`.'],
      ['The controller doesn’t decide what an error looks like', (code, files) => !/ResponseStatusException|new Problem|HttpStatus\.(BAD|NOT)/.test(files['TripController.java'] ?? ''), 'Throw your own exceptions from the services instead.'],
    ),
  ],
  hints: ['Start with `ApiErrors`. It needs three methods with `@ExceptionHandler`: for `TripNotFoundException`, for `IllegalArgumentException` and for `MethodArgumentNotValidException`.', 'For errors without fields, return `new Problem(e.getMessage(), Map.of())`. For the rules, fill a `TreeMap` as in the lesson “Say it once”.', 'The ages of the travellers: `request.travellers().stream().map(Traveller::age).toList()`. Then your `FareService` does the rest.'],
  takeaway: 'Anyone can now build on your API without asking you what went wrong. That’s worth more than another feature.',
}

const test = {
  questions: [
    ask('This record has rules, but a blank name still gets through. What’s missing?', ['`@Valid` in front of `@RequestBody`', '`@NotNull` next to `@NotBlank`', '`@Service` above the class', 'A `try` and `catch`'], 'Rules are only checked where `@Valid` asks for it.', 'record Guest(@NotBlank String name) {}\n\n@PostMapping("/guests")\nGuest add(@RequestBody Guest guest) { … }'),
    ask('Which status means “you sent something wrong”?', ['400', '500', '404', '201'], 'Numbers from 400 are the sender’s mistake, from 500 the server’s. 400 is Bad Request.'),
    ask('Two people want the last seat, and the second one is too late. Which status fits?', ['409', '400', '500', '204'], 'The request itself was fine. It only doesn’t fit how things are now, and that’s 409 Conflict.'),
    ask('What does `@Size(min = 2)` say when the list is `null`?', ['Nothing, it lets `null` pass', 'The list is too short', 'It throws a `NullPointerException`', 'It makes an empty list'], 'Most rules ignore `null`. Add `@NotNull` or `@NotEmpty` if it must be there.'),
    ask('You want every item of a list checked. What do you write?', ['`List<@Valid Item> items`', '`@NotEmpty List<Item> items`', '`@Size(min = 1) List<Item> items`', '`List<Item> items`, it happens anyway'], '`@Valid` in front of the item’s type tells Spring to look inside.'),
    ask('What does a class with `@RestControllerAdvice` do here?', ['It turns exceptions from all controllers into answers', 'It gives the controllers their services', 'It checks who is logged in', 'It answers requests that no controller wants'], 'It stands beside all controllers, and its `@ExceptionHandler` methods catch what they throw.'),
    ask('A customer sees the text of a `NullPointerException`, with class names and line numbers. What’s the problem?', ['It helps nobody, and tells attackers how your app is built', 'Nothing, it’s useful information', 'The message should be shorter', 'The status should be 200'], 'Log the details for yourself. Tell the customer only what they can act on.'),
    ask('An app crashes with status 500 when `seats` is -1. Whose fault is it?', ['The server’s: it should have answered 400', 'The sender’s: nobody should send -1', 'Nobody’s, 500 is the right answer', 'The database’s'], 'People will always send nonsense. Expecting it is your job.'),
    ask('Why write `TripNotFoundException` when `RuntimeException` works too?', ['You can handle it separately, and its name says what happened', 'It runs faster', 'Spring only accepts your own exceptions', 'It can’t be caught by accident'], 'With one class for all errors, you can’t answer 404 for one and 400 for another.'),
    ask('What does this print?', ['`checked`, then `refused`', '`checked`, then `booked`', 'Only `refused`', '`checked`, `refused`, then `booked`'], '`throw` leaves the block at once, so `booked` is never printed. `catch` goes on from there.', 'try {\n  System.out.println("checked");\n  throw new IllegalStateException("refused");\n  System.out.println("booked");\n} catch (IllegalStateException e) {\n  System.out.println(e.getMessage());\n}'),
    ask('A form has three mistakes. What should the API answer?', ['400, with all three', '400, with the first one', 'Three answers, one for each', '409, with the number of mistakes'], 'Then people can fix them in one go.'),
  ],
  tasks: [
    { name: 'New members', task: 'Handle `POST /members` with `{ name, email, age }`. The name must not be blank, the email must be there and look like one, and members are at least 16. Answer 201 with the name.', starter: `record NewMember(String name, String email, int age) {}

@RestController
class MemberController {

}
`, solution: `record NewMember(@NotBlank String name, @NotBlank @Email String email, @Min(16) int age) {}

@RestController
class MemberController {

  @PostMapping("/members")
  @ResponseStatus(HttpStatus.CREATED)
  String add(@Valid @RequestBody NewMember member) {
    return member.name();
  }
}
`, tests: [asks('Ada may join', ['POST /members', { send: { name: 'Ada', email: 'ada@example.com', age: 16 }, status: 201, body: 'Ada' }]), asks('A blank name is a 400', ['POST /members', { send: { name: ' ', email: 'ada@example.com', age: 30 }, status: 400 }]), asks('A strange email is a 400', ['POST /members', { send: { name: 'Ada', email: 'ada at home', age: 30 }, status: 400 }]), asks('No email at all is a 400', ['POST /members', { send: { name: 'Ada', age: 30 }, status: 400 }]), asks('15 is too young', ['POST /members', { send: { name: 'Ada', email: 'ada@example.com', age: 15 }, status: 400 }])] },
    { name: 'A packing list', task: 'Handle `POST /lists` with `{ title, items: [{ name, count }] }`. The title and every name must not be blank, every count is at least 1, and there’s at least one item. Answer 201 with the sum of all counts.', starter: `record Item(String name, int count) {}
record PackingList(String title, List<Item> items) {}

@RestController
class ListController {

}
`, solution: `record Item(@NotBlank String name, @Min(1) int count) {}
record PackingList(@NotBlank String title, @NotEmpty List<@Valid Item> items) {}

@RestController
class ListController {

  @PostMapping("/lists")
  @ResponseStatus(HttpStatus.CREATED)
  int add(@Valid @RequestBody PackingList list) {
    return list.items().stream().mapToInt(Item::count).sum();
  }
}
`, tests: [asks('Two pairs of socks and a hat make 3', ['POST /lists', { send: { title: 'Weekend', items: [{ name: 'socks', count: 2 }, { name: 'hat', count: 1 }] }, status: 201, body: 3 }]), asks('A list without a title is a 400', ['POST /lists', { send: { title: '', items: [{ name: 'hat', count: 1 }] }, status: 400 }]), asks('An empty list is a 400', ['POST /lists', { send: { title: 'Weekend', items: [] }, status: 400 }]), asks('An item without a name is a 400', ['POST /lists', { send: { title: 'Weekend', items: [{ name: 'hat', count: 1 }, { name: '', count: 1 }] }, status: 400 }]), asks('0 hats are a 400', ['POST /lists', { send: { title: 'Weekend', items: [{ name: 'hat', count: 0 }] }, status: 400 }])] },
    { name: 'The room is taken', task: 'Handle `POST /rooms/{number}` and answer `Room 3 is yours`. A room can be taken only once. After that, throw your own `RoomTakenException`, which answers 409.', starter: `@RestController
class RoomController {
  private final Set<Integer> taken = new HashSet<>();

}
`, solution: `@ResponseStatus(HttpStatus.CONFLICT)
class RoomTakenException extends RuntimeException {
  RoomTakenException(int number) {
    super("Room " + number + " is taken");
  }
}

@RestController
class RoomController {
  private final Set<Integer> taken = new HashSet<>();

  @PostMapping("/rooms/{number}")
  String take(@PathVariable int number) {
    if (!taken.add(number)) {
      throw new RoomTakenException(number);
    }
    return "Room " + number + " is yours";
  }
}
`, tests: [asks('The first one gets room 3', ['POST /rooms/3', { body: 'Room 3 is yours' }]), asks('The second one gets a 409', ['POST /rooms/3', {}], ['POST /rooms/3', { status: 409 }]), asks('Room 4 is still free', ['POST /rooms/3', {}], ['POST /rooms/4', { body: 'Room 4 is yours' }])] },
    { name: 'Two errors, one shape', task: 'Write a `@RestControllerAdvice`. A `NoSuchElementException` is answered with 404, an `IllegalArgumentException` with 400. Both answers look like `{ "error": "…" }`, with the exception’s message.', starter: `@RestControllerAdvice
class ApiErrors {

}
`, solution: `@RestControllerAdvice
class ApiErrors {

  @ExceptionHandler
  @ResponseStatus(HttpStatus.NOT_FOUND)
  Map<String, String> missing(NoSuchElementException e) {
    return Map.of("error", e.getMessage());
  }

  @ExceptionHandler
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  Map<String, String> wrong(IllegalArgumentException e) {
    return Map.of("error", e.getMessage());
  }
}
`, given: [file('PlatformController.java', `@RestController
class PlatformController {

  @GetMapping("/platforms/{number}")
  String platform(@PathVariable int number) {
    if (number < 1) {
      throw new IllegalArgumentException("Platforms start at 1");
    }
    if (number > 8) {
      throw new NoSuchElementException("There is no platform " + number);
    }
    return "Platform " + number;
  }
}
`)], tests: [gives('Platform 3 is fine', 'GET /platforms/3', 'Platform 3'), gives('Platform 9 is a 404', 'GET /platforms/9', { error: 'There is no platform 9' }, { status: 404 }), gives('Platform 0 is a 400', 'GET /platforms/0', { error: 'Platforms start at 1' }, { status: 400 }), status('Platform -5 too', 'GET /platforms/-5', 400)] },
  ],
}

export default { lessons, build, test }
