// Module 5: refusing bad requests, one shape for every error, and the door in front of it all.
import { ask, asks, careful, gives, status, tidy, works } from '../../checks.js'
import { travel } from '../../film.js'
import { file } from './parts.js'
import build from './judge/build.js'
import { lessons as more } from './errors.js'

const GROUP = { leader: 'Ines', travellers: [{ name: 'Ada', age: 34 }, { name: 'Bo', age: 9 }] }
const group = change => ({ send: { ...GROUP, ...change }, status: 400 })

const lessons = {
  ...more,
  'spring-nested': {
    mode: 'write',
    story: 'A school wants to book for thirty children at once. Your rules check the teacher’s name, and wave through a list of nameless children aged minus four.',
    learn: [
      'Rules on a record are checked when it’s marked `@Valid`. But Spring doesn’t look **inside** lists by itself.',
      'Write `List<@Valid Traveller>` and every item in the list is checked too.',
      'The list itself can have rules as well: `@NotEmpty` for at least one item, `@Size(min = 2, max = 9)` for how many.',
      'One bad item is enough to refuse the whole request.',
    ],
    used: 'Every order with several items, every import with many rows. The question to ask is always the same: who looks at the things **inside**?',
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
    used: 'In a log with thousands of lines, `GateClosedException` can be counted, searched and answered. `IllegalStateException` can’t. Good names for errors are what makes a big system repairable.',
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
    used: 'Try it with any sign-up form of a big site: all fields turn red at once. Behind it is an answer like the one you write here.',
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
      [[18, 19, 20, 21], 2, '{ stars: …, text: … }', 'One after the other goes into the map: the field’s name, and what’s wrong with it.'],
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
    ask('Your rule `@TicketNumber` gets `null`. What should its validator say?', ['`true`: whether it must be there is a question for `@NotNull`', '`false`: `null` isn’t a ticket number', 'It should throw a `NullPointerException`', 'Nothing, validators never get `null`'], 'One rule, one job. Then the same label also fits a field that may be empty.'),
    ask('Where does a filter stand?', ['In front of all controllers, for every request', 'Between the controller and the service', 'Behind the controller, for errors only', 'In the browser'], 'Every request comes through it on the way in, and every answer on the way out.'),
    ask('In production, this header is sometimes missing. Why?', ['A long answer has already left before the header is set', 'Headers can’t be set in a filter', '`doFilter` deletes all headers', 'The header has the wrong name'], 'Once the first bytes are on their way, headers are fixed. Set them before you call the chain.', 'chain.doFilter(request, response);\nresponse.setHeader("X-Request-Id", id);'),
    ask('A filter throws an exception. Your `@RestControllerAdvice` has a handler for it. What happens?', ['The handler never sees it, because the filter stands outside', 'The handler answers, as always', 'The app stops', 'The filter is tried again'], 'An advice watches over controllers. At the door, you have to write the answer yourself.'),
    ask('In a `ProblemDetail`, what belongs into `title`, and what into `detail`?', ['The kind of problem, and what happened this time', 'The status, and the exception’s class', 'What happened this time, and the kind of problem', 'The same text, short and long'], 'The title is always the same for one kind. The detail has the numbers and names of this case.'),
    ask('Where in this log do you look first?', ['At the last line that begins with `Caused by`', 'At the first line, it’s the most important', 'At the lines of Spring', 'At the time'], 'On top is who touched it last. At the bottom is where it began.', 'java.lang.IllegalStateException: Import failed\n    at com.example.Import.read(Import.java:14)\nCaused by: com.example.LineException: Line 3\n    at com.example.Import.line(Import.java:22)\nCaused by: java.lang.NumberFormatException: For input string: "12,5"\n    … 9 more'),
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
    { name: 'Seat 12C', task: 'Write the rule behind `@Seat`: a row from 1 to 30, without a zero in front, and then a letter from A to F. So `7A` and `30F` are seats, and `31A`, `07A`, `7G` and `A7` aren’t. `null` is fine.', starter: `@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = SeatValidator.class)
@interface Seat {
  String message() default "there's no such seat";
  Class<?>[] groups() default {};
  Class<? extends Payload>[] payload() default {};
}

class SeatValidator implements ConstraintValidator<Seat, String> {

}
`, solution: `@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = SeatValidator.class)
@interface Seat {
  String message() default "there's no such seat";
  Class<?>[] groups() default {};
  Class<? extends Payload>[] payload() default {};
}

class SeatValidator implements ConstraintValidator<Seat, String> {

  @Override
  public boolean isValid(String seat, ConstraintValidatorContext context) {
    if (seat == null) {
      return true;
    }
    if (!seat.matches("[1-9][0-9]?[A-F]")) {
      return false;
    }
    int row = Integer.parseInt(seat.substring(0, seat.length() - 1));
    return row <= 30;
  }
}
`, given: [file('Flight.java', `record Passenger(@NotBlank String name, @Seat String seat) {}

@RestController
class Flight {

  @PostMapping("/passengers")
  String add(@Valid @RequestBody Passenger passenger) {
    return passenger.name() + " sits in " + (passenger.seat() == null ? "any seat" : passenger.seat());
  }
}
`)], tests: [asks('7A and 30F are seats', ...['7A', '30F', '10C'].map(seat => ['POST /passengers', { send: { name: 'Ada', seat }, body: `Ada sits in ${seat}` }])), asks('31A and 7G aren’t', ...['31A', '99F', '7G'].map(seat => ['POST /passengers', { send: { name: 'Ada', seat }, status: 400 }])), asks('Neither are 07A, A7, 7 and 7AA', ...['07A', 'A7', '7', '7AA', ''].map(seat => ['POST /passengers', { send: { name: 'Ada', seat }, status: 400 }])), asks('No seat is fine', ['POST /passengers', { send: { name: 'Ada', seat: null }, body: 'Ada sits in any seat' }])] },
    { name: 'Closed for the night', task: 'Write the filter `NightWatch`. While `office.open()` is false, people may still look at everything with GET. Everything else is turned away with status 503 and the header `Retry-After` with the value `3600`.', starter: `@Component
class NightWatch extends OncePerRequestFilter {
  private final Office office;

  NightWatch(Office office) {
    this.office = office;
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {

  }
}
`, solution: `@Component
class NightWatch extends OncePerRequestFilter {
  private final Office office;

  NightWatch(Office office) {
    this.office = office;
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    if (!office.open() && !request.getMethod().equals("GET")) {
      response.setStatus(503);
      response.setHeader("Retry-After", "3600");
      return;
    }
    chain.doFilter(request, response);
  }
}
`, given: [file('Office.java', `/** Open from 8 to 20. Here, the hour is whatever you say it is. */
@Component
class Office {
  private int hour = 12;

  void hour(int hour) {
    this.hour = hour;
  }

  boolean open() {
    return hour >= 8 && hour < 20;
  }
}

@RestController
class Counter {
  private final Office office;
  private int sold = 0;

  Counter(Office office) {
    this.office = office;
  }

  /** Only here so that you can let the time pass. */
  @GetMapping("/clock/{hour}")
  int clock(@PathVariable int hour) {
    office.hour(hour);
    return hour;
  }

  @GetMapping("/tickets")
  int sold() {
    return sold;
  }

  @PostMapping("/tickets")
  int sell() {
    sold++;
    return sold;
  }
}
`)], tests: [asks('By day, tickets are sold', ['POST /tickets', { body: 1 }], ['GET /tickets', { body: 1 }]), asks('At night, nobody buys anything', ['GET /clock/23', {}], ['POST /tickets', { status: 503 }], ['GET /tickets', { body: 0 }]), asks('It says when to come back', ['GET /clock/3', {}], ['POST /tickets', { status: 503, that: ({ headers }) => (headers['retry-after'] === '3600' ? null : `The header Retry-After should be 3600, but it was ${headers['retry-after']}`) }]), asks('In the morning it goes on', ['GET /clock/23', {}], ['POST /tickets', { status: 503 }], ['GET /clock/8', {}], ['POST /tickets', { body: 1 }])] },
  ],
}

export default { lessons, build, test }
