// The Java of the code judge: what's given, what they begin with, and the answer.
import { file } from '../parts.js'
import { GIVEN as LANGUAGE, SOLUTION as NEWT } from '../newt/java.js'

const given = name => LANGUAGE.find(f => f.name === name).code
const swap = (text, ...pairs) => pairs.reduce((t, [from, to]) => { if (t.split(from).length !== 2) throw new Error(`Newt has changed: ${from}`); return t.replace(from, () => to) }, text)

// The machine of module 3, without its pen, but with some names that already have a value.
const machine = swap(NEWT['Machine.java'],
  ['  private final Paper paper;\n', '  private final List<Integer> printed = new ArrayList<>();\n'],
  ['  private Map<String, Integer> names = new HashMap<>();\n', '  private Map<String, Integer> names;\n'],
  ['  Machine(Program program, Paper paper) {\n    this.program = program;\n    this.paper = paper;\n', '  Machine(Program program, Map<String, Integer> given) {\n    this.program = program;\n    this.names = new HashMap<>(given);\n'],
  ['      case PRINT -> paper.print(stack.pop());\n      case FORWARD -> paper.forward(stack.pop());\n      case TURN -> paper.turn(stack.pop());\n      case COLOR -> paper.color(stack.pop());\n', '      case PRINT -> printed.add(stack.pop());\n      case FORWARD, TURN, COLOR -> stack.pop();\n'],
  [/\n {2}int at\(\) \{[\s\S]*$/.exec(NEWT['Machine.java'])[0], '\n  List<Integer> printed() {\n    return printed;\n  }\n}\n'],
)
const program = swap(given('Program.java'), [/ *String shown\(\) \{[\s\S]*?\n {2}\}\n/.exec(given('Program.java'))[0], ''], ['String name) {\n\n}', 'String name) {}'])

const NEWT_FILE = `/** Your own language, all in one file. You only need these two methods. Everything below is what you wrote in module 3. */
class Newt {

  /** What a run printed, how many steps it took, and whether it came to an end. */
  record Run(List<Integer> printed, int steps, boolean finished) {}

  /** Turns a text into a program. If that can't be done, a NewtException says why, and in which line. */
  static Program compile(String source) {
    return Compiler.compile(new Parser(Lexer.read(source)).program());
  }

  /** Runs a program, with some names that already have a value. After that many steps it's stopped, finished or not. */
  static Run run(Program program, Map<String, Integer> given, int limit) {
    Machine machine = new Machine(program, given);
    int steps = 0;
    while (steps < limit && machine.step()) {
      steps++;
    }
    return new Run(machine.printed(), steps, steps < limit);
  }
}

${given('NewtException.java')}
${given('Token.java')}
${given('Tree.java')}
${program}
${NEWT['Lexer.java']}
${NEWT['Parser.java']}
${NEWT['Compiler.java']}
${machine}`

export const GIVEN = [
  file('Newt.java', NEWT_FILE),
  file('Puzzle.java', `/** One test: what the program is given, and what it should print. */
record Case(@NotNull Map<String, Integer> given, @NotNull List<Integer> prints) {}

/** Everybody may see the shown tests. The secret ones are only for the judge. */
record Puzzle(String id, String name, String text, List<Case> shown, List<Case> secret) {

  /** All tests in a row, first the shown ones, then the secret ones. */
  List<Case> tests() {
    List<Case> all = new ArrayList<>(shown);
    all.addAll(secret);
    return all;
  }
}
`),
  file('Shelf.java', `/** All puzzles, the easy ones first. */
@Component
class Shelf {
  private final Map<String, Puzzle> puzzles = new LinkedHashMap<>();

  Shelf() {
    add("Two numbers", "You get a and b. Print what they are together.",
        List.of(new Case(Map.of("a", 2, "b", 3), List.of(5)), new Case(Map.of("a", 10, "b", -4), List.of(6))),
        List.of(new Case(Map.of("a", 0, "b", 0), List.of(0)), new Case(Map.of("a", 1200, "b", 34), List.of(1234)), new Case(Map.of("a", -5, "b", -6), List.of(-11))));
    add("The bigger one", "You get a and b. Print the bigger of the two.",
        List.of(new Case(Map.of("a", 3, "b", 8), List.of(8)), new Case(Map.of("a", 8, "b", 3), List.of(8))),
        List.of(new Case(Map.of("a", -2, "b", -9), List.of(-2)), new Case(Map.of("a", 5, "b", 5), List.of(5)), new Case(Map.of("a", 1, "b", 2), List.of(2))));
    add("Countdown", "You get n. Print n, then one less, and so on, down to 1.",
        List.of(new Case(Map.of("n", 3), List.of(3, 2, 1))),
        List.of(new Case(Map.of("n", 1), List.of(1)), new Case(Map.of("n", 0), List.of()), new Case(Map.of("n", 6), List.of(6, 5, 4, 3, 2, 1))));
    add("Nothing left over", "You get a and b. Print 1 if a can be divided by b with nothing left over. Otherwise print 0.",
        List.of(new Case(Map.of("a", 12, "b", 4), List.of(1)), new Case(Map.of("a", 13, "b", 4), List.of(0))),
        List.of(new Case(Map.of("a", 0, "b", 5), List.of(1)), new Case(Map.of("a", 3, "b", 8), List.of(0)), new Case(Map.of("a", 91, "b", 7), List.of(1))));
    add("Cut the planks", "Two planks are a and b centimetres long. Cut both into pieces that are all the same length, as long as possible, and with nothing left over. Print the length of a piece.",
        List.of(new Case(Map.of("a", 12, "b", 18), List.of(6)), new Case(Map.of("a", 35, "b", 10), List.of(5))),
        List.of(new Case(Map.of("a", 17, "b", 5), List.of(1)), new Case(Map.of("a", 100, "b", 100), List.of(100)), new Case(Map.of("a", 462, "b", 1071), List.of(21))));
    add("Lonely numbers", "Print all numbers from 2 up to n that can only be divided by 1 and by themselves.",
        List.of(new Case(Map.of("n", 10), List.of(2, 3, 5, 7))),
        List.of(new Case(Map.of("n", 2), List.of(2)), new Case(Map.of("n", 1), List.of()), new Case(Map.of("n", 30), List.of(2, 3, 5, 7, 11, 13, 17, 19, 23, 29))));
  }

  List<Puzzle> all() {
    return List.copyOf(puzzles.values());
  }

  Optional<Puzzle> find(String id) {
    return Optional.ofNullable(puzzles.get(id));
  }

  /** The id is made from the name: "Two numbers" becomes two-numbers. */
  String idOf(String name) {
    return name.toLowerCase().replaceAll("[^a-z0-9]+", " ").strip().replace(' ', '-');
  }

  Puzzle add(String name, String text, List<Case> shown, List<Case> secret) {
    Puzzle puzzle = new Puzzle(idOf(name), name, text, shown, secret);
    puzzles.put(puzzle.id(), puzzle);
    return puzzle;
  }
}
`),
  file('Report.java', `/** Solved, or the first thing that went wrong. */
enum Verdict { SOLVED, WRONG, BROKEN, TOO_SLOW }

/**
 * What the judge says about a program. passed is how many tests went well before it stopped,
 * steps is what all runs took together, and line is where a broken program broke. Otherwise it's null.
 */
record Report(Verdict verdict, int passed, int tests, int steps, Integer line, String message) {}
`),
]

export const START = {
  'PuzzleView.java': `/** What everybody may see of a puzzle. */
record PuzzleView(String id, String name, String text) {}
`,
  'PuzzleController.java': `@RestController
@RequestMapping("/api/puzzles")
class PuzzleController {
  private final Shelf shelf;
  private final Judge judge;

  PuzzleController(Shelf shelf, Judge judge) {
    this.shelf = shelf;
    this.judge = judge;
  }

  @GetMapping
  List<Puzzle> all() {
    return shelf.all();
  }

  @GetMapping("/{id}")
  Puzzle one(@PathVariable String id) {
    return shelf.find(id).orElseThrow();
  }

  @PostMapping("/{id}/answers")
  Report answer(@PathVariable String id, @RequestBody Answer answer) {
    return judge.judge(shelf.find(id).orElseThrow(), answer.source());
  }
}
`,
  'Exceptions.java': '',
  'ApiErrors.java': '@RestControllerAdvice\nclass ApiErrors {\n\n}\n',
  'Judge.java': `/** Runs a program against the tests of a puzzle, and says how it went. */
@Service
class Judge {
  static final int LIMIT = 10_000;

  Report judge(Puzzle puzzle, String source) {
    return new Report(Verdict.WRONG, 0, puzzle.tests().size(), 0, null, "The judge is still asleep.");
  }
}
`,
  'Answer.java': '/** A program that somebody hands in. */\nrecord Answer(String by, String source) {}\n',
  'Compiles.java': '',
  'NewPuzzle.java': `/** A puzzle that somebody has thought up, with a program that solves it. */
record NewPuzzle(String name, String text, List<Case> shown, List<Case> secret, String solution) {}
`,
  'Doorman.java': '',
  'Board.java': '',
}

export const SOLUTION = {
  'PuzzleView.java': `/** What everybody may see of a puzzle. Of the secret tests, only how many there are. */
record PuzzleView(String id, String name, String text, List<Case> shown, int secrets) {

  static PuzzleView of(Puzzle puzzle) {
    return new PuzzleView(puzzle.id(), puzzle.name(), puzzle.text(), puzzle.shown(), puzzle.secret().size());
  }
}
`,
  'PuzzleController.java': `@RestController
@RequestMapping("/api/puzzles")
class PuzzleController {
  private final Shelf shelf;
  private final Judge judge;
  private final Board board;

  PuzzleController(Shelf shelf, Judge judge, Board board) {
    this.shelf = shelf;
    this.judge = judge;
    this.board = board;
  }

  @GetMapping
  List<PuzzleView> all() {
    return shelf.all().stream().map(PuzzleView::of).toList();
  }

  @GetMapping("/{id}")
  PuzzleView one(@PathVariable String id) {
    return PuzzleView.of(find(id));
  }

  @PostMapping("/{id}/answers")
  Report answer(@PathVariable String id, @Valid @RequestBody Answer answer) {
    Report report = judge.judge(find(id), answer.source());
    if (report.verdict() == Verdict.SOLVED) {
      board.solved(id, answer.by(), report.steps());
    }
    return report;
  }

  @GetMapping("/{id}/best")
  List<Place> best(@PathVariable String id) {
    return board.best(find(id).id());
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  PuzzleView add(@Valid @RequestBody NewPuzzle sent) {
    String id = shelf.idOf(sent.name());
    if (shelf.find(id).isPresent()) {
      throw new NameTakenException(sent.name());
    }
    Report report = judge.judge(new Puzzle(id, sent.name(), sent.text(), sent.shown(), sent.secret()), sent.solution());
    if (report.verdict() != Verdict.SOLVED) {
      throw new NotSolvedException(report);
    }
    return PuzzleView.of(shelf.add(sent.name(), sent.text(), sent.shown(), sent.secret()));
  }

  private Puzzle find(String id) {
    return shelf.find(id).orElseThrow(() -> new NoSuchPuzzleException(id));
  }
}
`,
  'Exceptions.java': `class NoSuchPuzzleException extends RuntimeException {
  NoSuchPuzzleException(String id) {
    super("There's no puzzle called " + id);
  }
}

class NameTakenException extends RuntimeException {
  NameTakenException(String name) {
    super("There's already a puzzle called " + name);
  }
}

/** Whoever sets a puzzle has to solve it first. */
class NotSolvedException extends RuntimeException {
  NotSolvedException(Report report) {
    super("Test " + (report.passed() + 1) + " of " + report.tests() + ": " + report.message());
  }
}
`,
  'ApiErrors.java': `@RestControllerAdvice
class ApiErrors {

  @ExceptionHandler
  ProblemDetail missing(NoSuchPuzzleException e) {
    return problem(HttpStatus.NOT_FOUND, "No such puzzle", e.getMessage());
  }

  @ExceptionHandler
  ProblemDetail taken(NameTakenException e) {
    return problem(HttpStatus.CONFLICT, "Name taken", e.getMessage());
  }

  @ExceptionHandler
  ProblemDetail notSolved(NotSolvedException e) {
    return problem(HttpStatus.UNPROCESSABLE_CONTENT, "Your own program doesn't solve it", e.getMessage());
  }

  @ExceptionHandler
  ProblemDetail unreadable(HttpMessageNotReadableException e) {
    return problem(HttpStatus.BAD_REQUEST, "Unreadable", "This isn't the JSON that I expected.");
  }

  @ExceptionHandler
  ProblemDetail invalid(MethodArgumentNotValidException e) {
    Map<String, String> fields = new TreeMap<>();
    for (FieldError error : e.getBindingResult().getFieldErrors()) {
      fields.put(error.getField(), error.getDefaultMessage());
    }
    ProblemDetail problem = problem(HttpStatus.BAD_REQUEST, "Please check what you sent", "Something is missing, or doesn't fit.");
    problem.setProperty("fields", fields);
    return problem;
  }

  private static ProblemDetail problem(HttpStatus status, String title, String detail) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
    problem.setTitle(title);
    return problem;
  }
}
`,
  'Judge.java': `/** Runs a program against the tests of a puzzle, and stops at the first one that goes wrong. */
@Service
class Judge {
  static final int LIMIT = 10_000;

  Report judge(Puzzle puzzle, String source) {
    List<Case> tests = puzzle.tests();
    int passed = 0;
    int steps = 0;
    try {
      Program program = Newt.compile(source);
      for (Case test : tests) {
        Newt.Run run = Newt.run(program, test.given(), LIMIT);
        steps += run.steps();
        if (!run.finished()) {
          return new Report(Verdict.TOO_SLOW, passed, tests.size(), steps, null, "Still not finished after " + LIMIT + " steps.");
        }
        if (!run.printed().equals(test.prints())) {
          boolean secret = passed >= puzzle.shown().size();
          return new Report(Verdict.WRONG, passed, tests.size(), steps, null, secret ? "A secret test went wrong." : explain(test, run.printed()));
        }
        passed++;
      }
      return new Report(Verdict.SOLVED, passed, tests.size(), steps, null, "All tests passed.");
    } catch (NewtException e) {
      return new Report(Verdict.BROKEN, passed, tests.size(), steps, e.line(), e.getMessage());
    }
  }

  private static String explain(Case test, List<Integer> printed) {
    return "With " + new TreeMap<>(test.given()) + " it should print " + test.prints() + ", but it printed " + printed + ".";
  }
}
`,
  'Answer.java': `/** A program that somebody hands in. */
record Answer(
    @NotBlank(message = "who are you?") @Size(max = 20) String by,
    @NotBlank(message = "there's no program") @Size(max = 5000) String source) {}
`,
  'Compiles.java': `/** This text is a program that Newt understands. */
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = CompilesValidator.class)
@interface Compiles {
  String message() default "Newt can't read this";
  Class<?>[] groups() default {};
  Class<? extends Payload>[] payload() default {};
}

class CompilesValidator implements ConstraintValidator<Compiles, String> {

  @Override
  public boolean isValid(String source, ConstraintValidatorContext context) {
    if (source == null) {
      return true;
    }
    try {
      Newt.compile(source);
      return true;
    } catch (NewtException e) {
      return false;
    }
  }
}
`,
  'NewPuzzle.java': `/** A puzzle that somebody has thought up, with a program that solves it. */
record NewPuzzle(
    @NotBlank @Size(max = 40) String name,
    @NotBlank @Size(max = 500) String text,
    @NotEmpty @Size(max = 3) List<@Valid Case> shown,
    @NotEmpty @Size(max = 10) List<@Valid Case> secret,
    @NotBlank @Size(max = 5000) @Compiles String solution) {}
`,
  'Doorman.java': `/** Gives every request a number, and turns away what's far too big. */
@Component
class Doorman extends OncePerRequestFilter {
  private static final int BIGGEST = 20_000;

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String id = request.getHeader("X-Request-Id");
    response.setHeader("X-Request-Id", id == null ? UUID.randomUUID().toString() : id);
    if (request.getContentLength() > BIGGEST) {
      response.setStatus(413);
      response.setContentType("application/problem+json");
      response.getWriter().write("""
          { "title": "Too big", "status": 413, "detail": "Nobody reads more than 20,000 bytes here." }
          """);
      return;
    }
    chain.doFilter(request, response);
  }
}
`,
  'Board.java': `/** Somebody who solved a puzzle, and how many steps their best program takes. */
record Place(String by, int steps) {}

/** Who solves each puzzle with the fewest steps? */
@Component
class Board {
  private final Map<String, Map<String, Integer>> best = new HashMap<>();

  void solved(String puzzle, String by, int steps) {
    best.computeIfAbsent(puzzle, id -> new HashMap<>()).merge(by, steps, Math::min);
  }

  List<Place> best(String puzzle) {
    return best.getOrDefault(puzzle, Map.of()).entrySet().stream()
        .map(entry -> new Place(entry.getKey(), entry.getValue()))
        .sorted(Comparator.comparingInt(Place::steps).thenComparing(Place::by))
        .limit(10)
        .toList();
  }
}
`,
}
