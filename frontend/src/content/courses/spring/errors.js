// Module 5, the second half: rules of your own, one shape for all errors, the door in front of it all, and an incident.
import { asks, gives } from '../../checks.js'
import { travel } from '../../film.js'
import { file } from './parts.js'

/** Looks at one header of a reply. */
const header = (name, look) => ({ headers }) => look(headers[name.toLowerCase()])

export const lessons = {
  'spring-own-rule': {
    mode: 'write',
    story: 'Somebody types their ticket number, and swaps two digits. The app looks it up, finds nothing, and says “No such ticket”. They call you, quite angry, ticket in hand. A single digit at the end could have told them at once.',
    learn: [
      '`@Min` and `@Size` can’t know everything. For the rest, make a label of your own: an `@interface` with `@Constraint(validatedBy = …)`. It always needs the same three parts: `message`, `groups` and `payload`.',
      'The class behind it is a `ConstraintValidator<EvenHour, String>`: it’s for the label `@EvenHour`, and it looks at a `String`.',
      '`isValid` says yes or no. The message comes from the label, so the same rule can speak differently in two places.',
      'Let `null` through. Whether something has to be there is a question for `@NotNull` and `@NotBlank`. One rule, one job.',
    ],
    used: 'Card numbers, IBANs, ISBNs and parcel numbers all end with a check digit. That’s why a shop knows about your typo before it has asked any bank.',
    example: `@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = EvenHourValidator.class)
@interface EvenHour {
  String message() default "boats only leave at even hours";
  Class<?>[] groups() default {};
  Class<? extends Payload>[] payload() default {};
}

class EvenHourValidator implements ConstraintValidator<EvenHour, String> {

  @Override
  public boolean isValid(String time, ConstraintValidatorContext context) {
    if (time == null) {
      return true;
    }
    int hour = Integer.parseInt(time.substring(0, 2));
    return hour % 2 == 0;
  }
}

record Trip(@NotBlank String boat, @NotNull @EvenHour String leaves) {}

@RestController
class Harbour {

  @PostMapping("/trips")
  String add(@Valid @RequestBody Trip trip) {
    return trip.boat() + " leaves at " + trip.leaves();
  }
}`,
    visual: travel(['browser', 'the checks', 'EvenHourValidator', 'add()'],
      [26, 0, '{ boat: "Ida", leaves: "15:00" }', 'Somebody wants to leave at three.'],
      [21, 1, 'boat ✓ leaves ?', 'Spring goes through the labels. For `@EvenHour`, it doesn’t know the answer itself.'],
      [2, 1, 'validatedBy', 'But the label says who does.'],
      [[12, 16, 17], 2, '15 % 2 == 1', 'So it asks your class. 15 is odd, and the answer is no.', { tone: 'bad' }],
      [4, 1, 'boats only leave at even hours', 'The words come from the label.'],
      [26, 0, '400', 'From here on it’s like any other rule: the request is refused.', { tone: 'bad' }],
    ),
    task: 'Write the rule behind `@TicketNumber`: exactly 8 digits, and the last one is the last digit of the sum of the other seven. So `12345678` is fine, because 1+2+3+4+5+6+7 is 28. Let `null` through.',
    starter: `@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = TicketNumberValidator.class)
@interface TicketNumber {
  String message() default "that number has a typo";
  Class<?>[] groups() default {};
  Class<? extends Payload>[] payload() default {};
}

class TicketNumberValidator implements ConstraintValidator<TicketNumber, String> {

  @Override
  public boolean isValid(String number, ConstraintValidatorContext context) {
    return true;
  }
}
`,
    solution: `@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = TicketNumberValidator.class)
@interface TicketNumber {
  String message() default "that number has a typo";
  Class<?>[] groups() default {};
  Class<? extends Payload>[] payload() default {};
}

class TicketNumberValidator implements ConstraintValidator<TicketNumber, String> {

  @Override
  public boolean isValid(String number, ConstraintValidatorContext context) {
    if (number == null) {
      return true;
    }
    if (!number.matches("[0-9]{8}")) {
      return false;
    }
    int sum = 0;
    for (int i = 0; i < 7; i++) {
      sum += number.charAt(i) - '0';
    }
    return sum % 10 == number.charAt(7) - '0';
  }
}
`,
    given: [
      file('Refund.java', '/** Who wants their money back, and for which ticket. The second ticket is for the way back, if there was one. */\nrecord Refund(@NotBlank String name, @NotNull @TicketNumber String ticket, @TicketNumber(message = "check the return ticket") String back) {}\n'),
      file('RefundController.java', `@RestController
class RefundController {

  @PostMapping("/refunds")
  String refund(@Valid @RequestBody Refund refund) {
    return "Money back for " + refund.ticket();
  }
}

@RestControllerAdvice
class ApiErrors {

  @ExceptionHandler
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  Map<String, String> invalid(MethodArgumentNotValidException e) {
    Map<String, String> fields = new TreeMap<>();
    for (FieldError error : e.getBindingResult().getFieldErrors()) {
      fields.put(error.getField(), error.getDefaultMessage());
    }
    return fields;
  }
}
`),
    ],
    tests: [
      asks('Two good numbers', ['POST /refunds', { send: { name: 'Ada', ticket: '12345678' }, body: 'Money back for 12345678' }], ['POST /refunds', { send: { name: 'Bo', ticket: '99999993' }, body: 'Money back for 99999993' }]),
      asks('A wrong digit is noticed', ['POST /refunds', { send: { name: 'Ada', ticket: '12345778' }, status: 400, body: { ticket: 'that number has a typo' } }]),
      asks('So are too few digits, too many, and letters', ...['1234567', '123456784', '1234567a', ''].map(ticket => ['POST /refunds', { send: { name: 'Ada', ticket }, status: 400, body: { ticket: 'that number has a typo' } }])),
      asks('No return ticket is no problem', ['POST /refunds', { send: { name: 'Ada', ticket: '10000001', back: null }, body: 'Money back for 10000001' }]),
      asks('A wrong return ticket has its own words', ['POST /refunds', { send: { name: 'Ada', ticket: '10000001', back: '20000001' }, status: 400, body: { back: 'check the return ticket' } }]),
    ],
    hints: ['Three questions, in this order. Is it `null`? Then it’s fine. Isn’t it 8 digits? `number.matches("[0-9]{8}")` tells you. Does the sum fit?', 'A character is a number inside, and the digits stand in a row. So `number.charAt(i) - \'0\'` turns the character 7 into the number 7.', 'Add up the digits from 0 to 6 in a loop. `sum % 10` is the last digit of the sum. Compare it with the digit at place 7.'],
    takeaway: 'A rule of your own is a label and a small class. Write it once, and put it wherever that thing comes in. No service will ever see a wrong number again.',
  },

  'spring-problem-detail': {
    mode: 'write',
    story: 'Your app talks to three servers. One says `{ "error": … }`, one `{ "msg": … }`, and the third sends a whole web page. Your colleague has written a function `findOutWhatWentWrong`. It has 90 lines.',
    learn: [
      'There’s a standard for errors, RFC 9457: every problem has a `title`, a `status` and a `detail`. Spring has a class for it: `ProblemDetail`.',
      '`ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "…")` makes one. If a handler returns it, the answer gets that status, without any `@ResponseStatus`.',
      '`title` is the kind of problem, and always the same. `detail` is about this one case. `type` is an address that names the kind, so that a program can tell them apart.',
      'Whatever else would help goes in with `setProperty("left", 3)`. It stands beside the others in the JSON.',
    ],
    used: 'The answer has the type `application/problem+json`. Tools know what that means, and show the problem instead of a wall of text. With one line in the settings, `spring.mvc.problemdetails.enabled=true`, Spring’s own errors look like this as well.',
    example: `class CabinTakenException extends RuntimeException {
  private final int cabin;

  CabinTakenException(int cabin) {
    super("Somebody else sleeps in cabin " + cabin);
    this.cabin = cabin;
  }

  int cabin() {
    return cabin;
  }
}

@RestControllerAdvice
class ApiErrors {

  @ExceptionHandler
  ProblemDetail taken(CabinTakenException e) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
    problem.setTitle("Cabin taken");
    problem.setProperty("cabin", e.cabin());
    return problem;
  }
}

@RestController
class NightFerry {

  @PostMapping("/cabins/{number}")
  String book(@PathVariable int number) {
    throw new CabinTakenException(number);
  }
}`,
    visual: travel(['book()', 'ApiErrors', 'ProblemDetail', 'browser'],
      [31, 0, 'cabin 12 is taken', 'Somebody wants cabin 12, and it’s taken.', { tone: 'bad' }],
      [18, 1, 'CabinTakenException', 'The exception flies to the class that answers all errors.'],
      [19, 2, 'status: 409, detail: Somebody else…', 'A problem is made, with a status, and what happened this time.'],
      [20, 2, 'title: Cabin taken', 'The title names the kind of problem. It never has a number in it.'],
      [21, 2, 'cabin: 12', 'And the number, so that no program has to fish it out of a sentence.'],
      [22, 3, '409 application/problem+json', 'Status, title, detail, cabin: any app in the world knows how to read this.', { tone: 'good' }],
    ),
    task: 'Answer both exceptions with a `ProblemDetail`. `NoSuchBoatException`: 404, title `No such boat`. `BoatFullException`: 409, title `Boat full`, and two more properties: `wanted` and `left`. The detail is always the exception’s message.',
    starter: `@RestControllerAdvice
class ApiErrors {

}
`,
    solution: `@RestControllerAdvice
class ApiErrors {

  @ExceptionHandler
  ProblemDetail missing(NoSuchBoatException e) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
    problem.setTitle("No such boat");
    return problem;
  }

  @ExceptionHandler
  ProblemDetail full(BoatFullException e) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
    problem.setTitle("Boat full");
    problem.setProperty("wanted", e.wanted());
    problem.setProperty("left", e.left());
    return problem;
  }
}
`,
    given: [
      file('Exceptions.java', `class NoSuchBoatException extends RuntimeException {
  NoSuchBoatException(String name) {
    super("There’s no boat called " + name);
  }
}

class BoatFullException extends RuntimeException {
  private final int wanted;
  private final int left;

  BoatFullException(int wanted, int left) {
    super("You need " + wanted + " places, but only " + left + " are left");
    this.wanted = wanted;
    this.left = left;
  }

  int wanted() {
    return wanted;
  }

  int left() {
    return left;
  }
}
`),
      file('Boats.java', `@RestController
class Boats {
  private final Map<String, Integer> left = new HashMap<>(Map.of("Ida", 12, "Nora", 3));

  /** Takes some places, and says how many are left. */
  @PostMapping("/boats/{name}/places")
  int take(@PathVariable String name, @RequestParam int count) {
    if (!left.containsKey(name)) {
      throw new NoSuchBoatException(name);
    }
    if (count > left.get(name)) {
      throw new BoatFullException(count, left.get(name));
    }
    return left.merge(name, -count, Integer::sum);
  }
}
`),
    ],
    tests: [
      gives('Enough places: no problem', 'POST /boats/Nora/places?count=2', 1),
      asks('A boat that nobody knows', ['POST /boats/Titanic/places?count=2', { status: 404, body: { title: 'No such boat', status: 404, detail: 'There’s no boat called Titanic' } }]),
      asks('A full boat says how full', ['POST /boats/Nora/places?count=5', { status: 409, body: { title: 'Boat full', status: 409, detail: 'You need 5 places, but only 3 are left', wanted: 5, left: 3 } }]),
      asks('The answer says that it’s a problem', ['POST /boats/Nora/places?count=5', { status: 409, that: header('content-type', v => (v?.startsWith('application/problem+json') ? null : 'The type of the answer should be application/problem+json. Return the ProblemDetail itself, and Spring sees to that.')) }]),
    ],
    hints: ['Two methods with `@ExceptionHandler`, one for each exception. Both return a `ProblemDetail`.', '`ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage())` does most of it. Then `problem.setTitle("No such boat");`.', 'The two numbers: `problem.setProperty("wanted", e.wanted());`, and the same with `left`. The status is already in the problem, so you need no `@ResponseStatus`.'],
    takeaway: 'Don’t invent a shape for errors. There is one, with a number that people can look up, and Spring already speaks it.',
  },

  'spring-doorman': {
    mode: 'write',
    story: '“I got an error yesterday, around noon.” Your log has 40,000 lines from yesterday around noon. If only every request had a number, and people could tell you theirs.',
    learn: [
      'A **filter** stands in front of all controllers. Every request comes through it, and on the way out, so does every answer.',
      'Extend `OncePerRequestFilter`, make it a `@Component`, and write `doFilterInternal`. `chain.doFilter(request, response)` lets the request in. Without that line, nobody gets any further.',
      'Set headers **before** you let the request in. When the controller is done, the answer may already be on its way, and then it’s too late.',
      'A filter stands outside, so `@RestControllerAdvice` never sees what goes wrong in it. If you turn somebody away here, you write the answer yourself.',
    ],
    used: 'Spring Security is a row of such filters. That’s why you can be refused before any controller has heard of you. Request numbers, logs with times, limits for each visitor: all of that lives at the door.',
    example: `@Component
class Doorman extends OncePerRequestFilter {

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    if (request.getHeader("X-Ticket") == null) {
      response.setStatus(401);
      response.getWriter().write("Your ticket, please");
      return;
    }
    response.setHeader("X-Deck", "2");
    chain.doFilter(request, response);
    System.out.println(request.getRequestURI() + " got " + response.getStatus());
  }
}

@RestController
class Cinema {

  @GetMapping("/film")
  String film() {
    return "The film has begun";
  }
}`,
    visual: travel(['browser', 'Doorman', 'film()'],
      [22, 0, 'GET /film', 'Two people want to see the film. The first one has no ticket.'],
      [[7, 8, 9, 10], 1, '401 Your ticket, please', 'The filter gets the request first. It writes the answer itself, and `return` ends it here.', { tone: 'bad' }],
      [22, 0, 'GET /film, X-Ticket: 77', 'The second one has a ticket.'],
      [12, 1, 'X-Deck: 2', 'The header goes onto the answer while there is still nothing in it.'],
      [[13, 23], 2, 'The film has begun', '`chain.doFilter` lets the request in, and the controller answers.'],
      [14, 1, '/film got 200', 'On the way out, the filter sees how it went, and writes it down.', { tone: 'good' }],
    ),
    task: 'Give every request a number. If it brings one in the header `X-Request-Id`, keep it. Otherwise make one: `UUID.randomUUID().toString()`. Put it on the answer as `X-Request-Id`, and into the request as the attribute `id`, for the controllers. But a body of more than 1000 bytes is turned away with status 413, and still gets its number.',
    starter: `@Component
class RequestNumbers extends OncePerRequestFilter {

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    chain.doFilter(request, response);
  }
}
`,
    solution: `@Component
class RequestNumbers extends OncePerRequestFilter {

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String id = request.getHeader("X-Request-Id");
    if (id == null) {
      id = UUID.randomUUID().toString();
    }
    response.setHeader("X-Request-Id", id);
    request.setAttribute("id", id);
    if (request.getContentLength() > 1000) {
      response.setStatus(413);
      return;
    }
    chain.doFilter(request, response);
  }
}
`,
    given: [file('Complaints.java', `record Complaint(String text) {}

@RestController
class Complaints {
  private final List<String> heard = new ArrayList<>();

  /** The number of the request is the number of the complaint. */
  @PostMapping("/complaints")
  Map<String, Object> complain(@RequestBody Complaint complaint, HttpServletRequest request) {
    heard.add(complaint.text());
    return Map.of("number", request.getAttribute("id"));
  }

  @GetMapping("/complaints/count")
  int count() {
    return heard.size();
  }
}
`)],
    tests: [
      asks('A number of its own is kept', ['POST /complaints', { send: { text: 'Too loud' }, headers: { 'X-Request-Id': 'phone-17' }, body: { number: 'phone-17' }, that: header('x-request-id', v => (v === 'phone-17' ? null : `The answer should have the header X-Request-Id with phone-17, but it was ${v}`)) }]),
      asks('Without one, it gets a new one', ['POST /complaints', { send: { text: 'Too quiet' }, that: ({ body, headers }) => (/^[0-9a-f-]{36}$/.test(headers['x-request-id'] ?? '') && headers['x-request-id'] === body.number ? null : `The header and the attribute should be the same new number. The header was ${headers['x-request-id']}, and the controller found ${body.number}.`) }]),
      asks('Two requests, two numbers', ['GET /complaints/count', { keep: (k, r) => { k.first = r.headers['x-request-id'] } }], ['GET /complaints/count', { that: (r, k) => (r.headers['x-request-id'] !== k.first ? null : `Both requests got the number ${k.first}`) }]),
      asks('Even an error has a number', ['GET /nowhere', { status: 404, that: header('x-request-id', v => (v ? null : 'The header X-Request-Id is missing on a 404')) }]),
      asks('A novel is turned away, with a number, and nobody reads it', ['POST /complaints', { send: { text: 'x'.repeat(2000) }, status: 413, that: header('x-request-id', v => (v ? null : 'The header X-Request-Id is missing. Set it before you turn anybody away.')) }], ['GET /complaints/count', { body: 0 }]),
    ],
    hints: ['Find the number first: `String id = request.getHeader("X-Request-Id");`. If it’s `null`, make a new one.', 'Then hand it on, in both directions: `response.setHeader("X-Request-Id", id);` and `request.setAttribute("id", id);`. Both stand before `chain.doFilter`.', '`request.getContentLength()` tells you how long the body is, without reading it. If it’s more than 1000: `response.setStatus(413);`, and `return;` before the chain.'],
    takeaway: 'What’s true for every request belongs at the door, and not into forty controllers. And from now on you can say: “Tell me your number, and I’ll tell you what happened.”',
  },

  'spring-fault-cause': {
    mode: 'incident',
    home: 'trains',
    story: 'Every night at three, the railway next door sends you its trains for the day. Tonight your server said no, forty times in a row, and in the morning your screens are empty. “Your server is broken”, they write. “It says 500.”',
    log: `2026-03-14T03:00:07.590Z ERROR 1 --- [nio-8080-exec-1] com.example.trains.ApiErrors             : Nobody expected this

java.lang.IllegalStateException: Import failed
    at com.example.trains.Timetable.read(Timetable.java:12)
    at com.example.trains.TrainController.read(TrainController.java:14)
    at java.base/jdk.internal.reflect.DirectMethodHandleAccessor.invoke(DirectMethodHandleAccessor.java:103)
    at java.base/java.lang.reflect.Method.invoke(Method.java:580)
    ... 41 more lines of Java, Spring and Tomcat
Caused by: java.time.format.DateTimeParseException: Text '24:10' could not be parsed: Invalid value for HourOfDay (valid values 0 - 23): 24
    at java.base/java.time.format.DateTimeFormatter.createError(DateTimeFormatter.java:2079)
    at java.base/java.time.format.DateTimeFormatter.parse(DateTimeFormatter.java:2014)
    ... 2 more lines of Java, Spring and Tomcat
    at com.example.trains.Timetable.train(Timetable.java:18)
    at java.base/java.util.stream.ReferencePipeline$3$1.accept(ReferencePipeline.java:197)
    ... 8 more lines of Java, Spring and Tomcat
    at com.example.trains.Timetable.read(Timetable.java:8)
    ... 44 common frames omitted
Caused by: java.time.DateTimeException: Invalid value for HourOfDay (valid values 0 - 23): 24
    at java.base/java.time.temporal.ValueRange.checkValidIntValue(ValueRange.java:338)
    at java.base/java.time.temporal.ChronoField.checkValidIntValue(ChronoField.java:737)
    ... 6 more lines of Java, Spring and Tomcat
    ... 57 common frames omitted`,
    find: {
      ask: 'One error, told three times, each time from closer by. Which line says what was really wrong? Click it.',
      line: [9, 18],
      leads: 18,
      right: 'Yes. No clock has 24 hours, and this one text, `24:10`, stopped the whole list. The two `Caused by` say the same: the upper one names the text, the lowest one is where it began.',
      wrong: {
        1: 'This is what we wrote into the log ourselves, when we had no idea what it was.',
        3: 'That’s only what `read` made of it: “Import failed”. We knew that already. The reason is further down.',
        '4-5': 'Here’s the way it came up again. In line 12, somebody caught an exception and packed it into a new one. What was in the parcel?',
        13: 'Close! This is **where** it happened: line 18 of your `Timetable`. A line above says **what** happened.',
        16: 'One of yours, but it only passed it on. Look at the line that begins with `Caused by`.',
        '6-8': 'These lines belong to Java and Spring. They work. Look for `Caused by`.',
        '10-12': 'These lines belong to Java. They work. Look at the `Caused by` right above them.',
      },
      otherwise: 'Go to the end of the log, and then up, until a line begins with `Caused by`.',
    },
    learn: [
      '`Caused by` is read from the **bottom up**. On top is what the last one said who touched it: “Import failed”. At the bottom is what happened.',
      'In between, look for your own files. `Timetable.java` is yours. The lines from `java.base` and Spring only show the way there.',
      'A railway writes 24:10 when a train leaves ten minutes after midnight. `LocalTime` ends at 23:59. So the list was wrong for us, and that’s a **400**, with the number of the line. A 500 says “try again later”, and that’s what they did, forty times.',
      'Never swallow the cause. `new BadLineException(number, "…", e)` hands it on as the last value. Without it, this log would have ended at “Import failed”.',
    ],
    errors: [
      { name: 'DateTimeParseException', says: 'Text \'24:10\' could not be parsed', means: 'A text should have been a date or a time, and isn’t one, or not in this form.', fix: 'Catch it where you read the text, and say which text it was. Dates look like `2026-02-28`, and times like `07:45`, always with two digits.' },
      { name: 'HttpMessageNotReadableException', says: 'JSON parse error: Cannot deserialize value of type `int` from String "two"', means: 'The body of a request is broken, or a value in it has the wrong type.', fix: 'It’s answered with 400 all by itself. The log names the field. If it’s your own app that sends this, repair the app.' },
      { name: 'MethodArgumentNotValidException', says: 'Validation failed for argument [0] in public java.lang.String …', means: 'A request broke the rules on a record with `@Valid`.', fix: 'That’s not a bug, the rules did their job. Answer with all the fields, so that people can repair them.' },
      { name: 'UnexpectedTypeException', says: 'HV000030: No validator could be found for constraint \'jakarta.validation.constraints.NotBlank\' validating type \'java.lang.Integer\'', means: 'A rule sits on something that it can’t check, like `@NotBlank` on a number.', fix: 'Take the rule that fits: `@NotBlank` for texts, `@NotNull` and `@Min` for numbers, `@NotEmpty` for lists.' },
      { name: 'IllegalStateException', says: 'Ambiguous @ExceptionHandler method mapped for [ExceptionHandler{exceptionType=java.lang.IllegalArgumentException, mediaType=*/*}]', means: 'Two methods in one class want to answer the same exception, so the app doesn’t even start.', fix: 'Leave one of them. It happens easily when two people have added a handler on the same day.' },
    ],
    task: 'Repair `Timetable`: a line that nobody can read throws the `BadLineException` that a colleague has already written, with the number of the line, and the exception that caused it. Let it fly, so that `ApiErrors` can answer with 400. A line without exactly three parts is bad as well.',
    file: 'Timetable.java',
    starter: `@Service
class Timetable {
  private final List<Train> trains = new ArrayList<>();

  /** Reads one train in each line, like T8;07:45;Calder. */
  int read(String text) {
    try {
      List<Train> found = text.lines().map(this::train).toList();
      trains.addAll(found);
      return found.size();
    } catch (RuntimeException e) {
      throw new IllegalStateException("Import failed", e);
    }
  }

  private Train train(String line) {
    String[] parts = line.split(";");
    return new Train(parts[0], LocalTime.parse(parts[1]), parts[2]);
  }

  List<Train> all() {
    return trains;
  }
}
`,
    solution: `@Service
class Timetable {
  private final List<Train> trains = new ArrayList<>();

  /** Reads one train in each line, like T8;07:45;Calder. */
  int read(String text) {
    List<Train> found = new ArrayList<>();
    for (String line : text.lines().toList()) {
      found.add(train(found.size() + 1, line));
    }
    trains.addAll(found);
    return found.size();
  }

  private Train train(int number, String line) {
    String[] parts = line.split(";");
    if (parts.length != 3) {
      throw new BadLineException(number, "a train, a time and a place, please", null);
    }
    try {
      return new Train(parts[0], LocalTime.parse(parts[1]), parts[2]);
    } catch (DateTimeParseException e) {
      throw new BadLineException(number, parts[1] + " isn't a time between 00:00 and 23:59", e);
    }
  }

  List<Train> all() {
    return trains;
  }
}
`,
    given: [
      file('Train.java', 'record Train(String name, LocalTime leaves, String to) {}\n'),
      file('BadLineException.java', `/** Somebody sent us a list with a line that we can't read. */
class BadLineException extends RuntimeException {
  BadLineException(int number, String why, Throwable cause) {
    super("Line " + number + ": " + why, cause);
  }
}
`),
      file('TrainController.java', `record Import(String trains) {}

@RestController
@RequestMapping("/trains")
class TrainController {
  private final Timetable timetable;

  TrainController(Timetable timetable) {
    this.timetable = timetable;
  }

  @PostMapping
  int read(@RequestBody Import sent) {
    return timetable.read(sent.trains());
  }

  @GetMapping
  List<Train> all() {
    return timetable.all();
  }
}
`),
      file('ApiErrors.java', `@RestControllerAdvice
class ApiErrors {
  private static final Logger log = LoggerFactory.getLogger(ApiErrors.class);

  @ExceptionHandler
  ProblemDetail badLine(BadLineException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage());
  }

  /** For everything that nobody has thought of. We get all of it, and they only get a sentence. */
  @ExceptionHandler
  ProblemDetail surprise(RuntimeException e) {
    log.error("Nobody expected this", e);
    return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong here. We're looking into it.");
  }
}
`),
    ],
    alarm: [['POST /trains', { trains: 'T8;23:40;Calder\nT9;24:10;Mornvale\nT1;05:55;Calder' }]],
    tests: [
      asks('A good list is read as before', ['POST /trains', { send: { trains: 'T8;07:45;Calder\nT9;23:59;Mornvale' }, body: 2 }], ['GET /trains', { body: [{ name: 'T8', leaves: '07:45:00', to: 'Calder' }, { name: 'T9', leaves: '23:59:00', to: 'Mornvale' }] }]),
      asks('24:10 is a 400, and names the line', ['POST /trains', { send: { trains: 'T8;23:40;Calder\nT9;24:10;Mornvale' }, status: 400, that: ({ body }) => (/\b2\b/.test(body?.detail ?? '') ? null : `The detail should name line 2, but it was ${JSON.stringify(body?.detail)}`) }]),
      asks('A line with a part missing is a 400 too', ['POST /trains', { send: { trains: 'T8;07:45' }, status: 400, that: ({ body }) => (/\b1\b/.test(body?.detail ?? '') ? null : `The detail should name line 1, but it was ${JSON.stringify(body?.detail)}`) }]),
      asks('A bad list leaves nothing behind', ['POST /trains', { send: { trains: 'T8;07:45;Calder\nT9;late;Mornvale' }, status: 400 }], ['GET /trains', { body: [] }]),
    ],
    hints: ['The `catch` in `read` turns every error into “Import failed”, also the good ones that name a line. It can go.', 'Count the lines while you read them: a `for` loop over `text.lines().toList()`, and `train(found.size() + 1, line)`.', 'In `train`: `try { … } catch (DateTimeParseException e) { throw new BadLineException(number, "…", e); }`. Before that, look at `parts.length`.'],
    takeaway: 'Read it from the bottom: the last `Caused by`, and the first line below it that’s yours. Then ask whose mistake it is. If it’s theirs, tell them which line, and they’ll repair it without you.',
    after: {
      first: 'Tell the railway next door about line 2, and they send the list again without it. Your screens are full before you’ve changed any code.',
      never: 'Have a test that sends the worst list you can think of: no time, two times, an empty line, 24:10. And let an alarm go off when the import has said no twice, not after forty times.',
    },
  },
}
