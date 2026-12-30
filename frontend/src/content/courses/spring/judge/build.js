// The build of module 5: a judge that runs strangers' programs, and is never surprised by any of them.
import { asks, careful, step, tidy, works } from '../../../checks.js'
import { file } from '../parts.js'
import { GIVEN, SOLUTION, START } from './java.js'
import page from './page.js'

const at = (puzzle, path = '') => `/api/puzzles/${puzzle}${path}`
const hand = (puzzle, source, want, by = 'Ada') => [`POST ${at(puzzle, '/answers')}`, { send: { by, source }, ...want }]
const show = v => JSON.stringify(v)
/** Hands in a program, and compares some facts of the report. */
const judged = (puzzle, source, wanted) => hand(puzzle, source, { that: ({ body }) => { const bad = Object.keys(wanted).find(k => show(body?.[k]) !== show(wanted[k])); return bad ? `For “${source.replaceAll('\n', ' ')}”, the report should say ${bad}: ${show(wanted[bad])}, but it says ${show(body?.[bad])}.` : null } })
const isProblem = ({ body, headers }) => (!headers['content-type']?.startsWith('application/problem+json') ? 'The answer should be a ProblemDetail, so return one from your handler.' : body?.title && body.detail ? null : 'The problem needs a title and a detail.')
/** A refusal that says what's wrong with each of these fields. */
const refuses = (line, send, ...fields) => [line, { send, status: 400, that: reply => isProblem(reply) ?? (fields.every(f => typeof reply.body.fields?.[f] === 'string') ? null : `The problem should have fields, and in there ${fields.join(' and ')}. It has ${show(reply.body.fields)}.`) }]
const SQUARE = { name: 'Square', text: 'Print n times n.', shown: [{ given: { n: 3 }, prints: [9] }], secret: [{ given: { n: 0 }, prints: [0] }, { given: { n: -4 }, prints: [16] }], solution: 'print n * n' }
const sets = change => ({ ...SQUARE, ...change })
const SMART = 'if a > b { print a } else { print b }'
const LONG = 'big = a if b > big { big = b } print big'

export default {
  page,
  intro: 'A stranger sends you a program, and you run it. It may be wrong, it may crash, and it may never stop. That’s what sites like LeetCode do, a million times a day, and today you build one. The programs are written in Newt, your own language from module 3. And at real contests, every solved puzzle earns a balloon.',
  steps: [
    'Show the puzzles, but not the secret tests. `PuzzleView` has `id`, `name`, `text`, `shown`, and `secrets`: only how many there are. Both `GET /api/puzzles` and `GET /api/puzzles/{id}` answer with it. For a puzzle that doesn’t exist, throw your own exception, and answer 404 with a `ProblemDetail`.',
    'Judge an answer. `Judge` compiles the program, runs it for each test, and compares what it printed. It stops at the first test that goes wrong: `WRONG`, with the number of tests that passed. For a shown test, the message says what it should print, and what it printed. For a secret one, it gives nothing away.',
    'Expect the worst. A program that can’t be compiled, or that crashes on the way, is `BROKEN`, with its line and what Newt says. One that isn’t finished after 10,000 steps is `TOO_SLOW`. Both are normal answers with status 200: the judge has done its job.',
    'Refuse what isn’t an answer. In `Answer`, `by` must not be blank and has at most 20 characters, `source` must not be blank and has at most 5000. A request that breaks the rules gets a 400 as a `ProblemDetail`, with a property `fields` that says what’s wrong with each. So does a body that isn’t even JSON, only without `fields`.',
    'Let people set puzzles: `POST /api/puzzles` with a `NewPuzzle`. Write a rule of your own, `@Compiles`: the solution has to be a program that Newt can read. And whoever sets a puzzle must have solved it, so let the judge look at it first. If their own program fails, it’s a 422. If the name is taken, a 409. Otherwise it’s 201, with the `PuzzleView`.',
    'Put a `Doorman` in front. Every answer gets a header `X-Request-Id`: the one that the request brought, or a new one. And a request of more than 20,000 bytes is turned away with 413 before anybody has read it.',
    'Who needs the fewest steps? `GET /api/puzzles/{id}/best` lists everybody who has solved a puzzle, as `{ "by": "Ada", "steps": 20 }`. Each person is there once, with their best program. The fewest steps come first, and for a tie, the name decides.',
  ],
  tips: [
    'Give `PuzzleView` a static method that makes one from a `Puzzle`: `static PuzzleView of(Puzzle puzzle)`. Then the list is `shelf.all().stream().map(PuzzleView::of).toList()`. For the missing one: `shelf.find(id).orElseThrow(() -> new NoSuchPuzzleException(id))`, and a method in `ApiErrors`.',
    'Compile once, and run often: `Program program = Newt.compile(source);`, then a loop over `puzzle.tests()`. `Newt.run(program, test.given(), LIMIT)` gives you a `Run` with `printed()` and `steps()`. Two lists are equal if `equals` says so. Whether a test is secret, you know from how many have passed: the shown ones come first.',
    '`Newt.compile` and `Newt.run` both throw a `NewtException`, and it knows its `line()`. One `try` around everything is enough. For the endless ones, ask `run.finished()` before you compare anything.',
    'It’s `@Valid` in the controller, labels in the record, and a handler for `MethodArgumentNotValidException`. Collect the fields in a `TreeMap`, and hang it on with `problem.setProperty("fields", fields)`. Broken JSON throws an `HttpMessageNotReadableException`.',
    'In `CompilesValidator`, call `Newt.compile(source)` and see whether it throws. The rest are rules that you know: something in every field, at least one test of each kind, and `@Valid` for each `Case`. To judge it, make a `Puzzle` that isn’t on the shelf yet. `shelf.idOf(name)` tells you its id.',
    'Extend `OncePerRequestFilter`, and don’t forget `@Component`. Set the header first. If `request.getContentLength()` is too big, set the status, write a bit of JSON with `response.getWriter()`, and `return` without calling the chain.',
    'Keep a map in a map: for each puzzle, who needed how many steps. `computeIfAbsent(puzzle, id -> new HashMap<>())` gives you the inner one, and `merge(by, steps, Math::min)` keeps the smaller number. Sort with `Comparator.comparingInt(Place::steps).thenComparing(Place::by)`.',
  ],
  given: GIVEN,
  adds: START,
  solution: SOLUTION,
  checks: [
    ...step(1,
      ...works(
        asks('A puzzle shows its open tests, and counts the secret ones', [`GET ${at('two-numbers')}`, { has: { id: 'two-numbers', name: 'Two numbers', secrets: 3, shown: [{ given: { a: 2, b: 3 }, prints: [5] }, { given: { a: 10, b: -4 }, prints: [6] }] } }]),
        asks('The whole shelf', ['GET /api/puzzles', { that: ({ body }) => (Array.isArray(body) && body.length === 6 && body.every(p => p.secrets > 0 && p.text && p.shown?.length) ? null : 'There should be 6 puzzles, each with id, name, text, shown and secrets.') }]),
        asks('A puzzle that nobody knows is a 404, and a proper problem', [`GET ${at('perpetual-motion')}`, { status: 404, that: isProblem }], [hand('perpetual-motion', 'print 1')[0], { ...hand('perpetual-motion', 'print 1')[1], status: 404 }]),
      ),
      ...careful(
        asks('No secret gets out', ['GET /api/puzzles', { that: ({ body }) => (/1200|1234|-11/.test(show(body)) ? 'The secret tests are in the answer. Anybody can open the network tab of their browser and read them.' : null) }], [`GET ${at('two-numbers')}`, { that: ({ body }) => (/1200|1234/.test(show(body)) ? 'The secret tests are in the answer for one puzzle.' : null) }]),
      ),
    ),
    ...step(2,
      ...works(
        asks('A right answer is solved', judged('two-numbers', 'print a + b', { verdict: 'SOLVED', passed: 5, tests: 5, steps: 20, line: null }), judged('countdown', 'while n > 0 { print n n = n - 1 }', { verdict: 'SOLVED', passed: 4 })),
        asks('A wrong one is found by the first test', judged('two-numbers', 'print a - b', { verdict: 'WRONG', passed: 0, tests: 5 })),
        asks('It says what it should print, and what it printed', hand('the-bigger-one', 'print a + 700', { that: ({ body }) => (/\b8\b/.test(body?.message) && /\b703\b/.test(body?.message) ? null : `The message should name the 8 that it should print, and the 703 that it printed. It was “${body?.message}”.`) })),
      ),
      ...careful(
        asks('An answer that only knows the open tests is caught', judged('the-bigger-one', 'if a == 3 { print 8 } else { print a }', { verdict: 'WRONG', passed: 4, tests: 5 }), judged('two-numbers', 'if a == 2 { print 5 } else { print 6 }', { verdict: 'WRONG', passed: 2 })),
        asks('And learns nothing about the secret one', hand('two-numbers', 'if a == 1200 { print 7 } else { print a + b }', { that: ({ body }) => (body?.passed !== 3 ? `Three tests should pass before the fourth goes wrong, but passed is ${body?.passed}.` : /1200|1234|\b34\b|\b7\b/.test(body.message) ? 'The message gives a secret test away. After ten tries, people would know them all.' : null) })),
        asks('Too much is wrong as well, and so is nothing', judged('two-numbers', 'print a + b print 1', { verdict: 'WRONG', passed: 0 }), judged('two-numbers', 'c = a + b', { verdict: 'WRONG', passed: 0 })),
      ),
    ),
    ...step(3,
      ...works(
        asks('Not a program: broken, with the line', judged('two-numbers', 'c = a + b\nprint (c', { verdict: 'BROKEN', passed: 0, line: 2 })),
        asks('A crash on the way: broken, and with what Newt says', hand('nothing-left-over', 'c = a / b\nprint c / (a - 13) * 0 + 1 - (a - c * b)', { that: ({ body }) => (body?.verdict !== 'BROKEN' ? `A division by zero should be BROKEN, but it’s ${body?.verdict}.` : body.passed !== 1 || body.line !== 2 ? `It breaks in line 2, after 1 test. The report says line ${body.line}, after ${body.passed}.` : /zero/.test(body.message) ? null : 'The message should be the one from Newt.') })),
        asks('A program without end is stopped', judged('countdown', 'while 1 > 0 { n = n + 1 }', { verdict: 'TOO_SLOW', passed: 0 })),
      ),
      ...careful(
        asks('Afterwards the judge is as fresh as before', judged('countdown', 'while 1 > 0 { print 1 }', { verdict: 'TOO_SLOW' }), judged('countdown', 'fun f(k) { f(k) } f(1)', { verdict: 'BROKEN' }), judged('two-numbers', 'print b + a', { verdict: 'SOLVED', steps: 20 })),
      ),
    ),
    ...step(4,
      ...works(
        asks('An answer from nobody is refused', refuses(`POST ${at('two-numbers', '/answers')}`, { by: ' ', source: 'print a + b' }, 'by')),
        asks('Both mistakes at once', refuses(`POST ${at('two-numbers', '/answers')}`, { source: '' }, 'by', 'source')),
      ),
      ...careful(
        asks('20 characters are a name, 21 aren’t', hand('two-numbers', 'print a + b', {}, 'x'.repeat(20)), refuses(`POST ${at('two-numbers', '/answers')}`, { by: 'x'.repeat(21), source: 'print a + b' }, 'by')),
        asks('5000 characters are a program, 5001 aren’t', hand('two-numbers', `print a + b${' '.repeat(4989)}`, {}), refuses(`POST ${at('two-numbers', '/answers')}`, { by: 'Ada', source: `print a + b${' '.repeat(4990)}` }, 'source')),
        asks('Half a message is a problem too', [`POST ${at('two-numbers', '/answers')}`, { send: '{ "by": "Ada", ', status: 400, that: isProblem }]),
      ),
    ),
    ...step(5,
      ...works(
        asks('A new puzzle goes onto the shelf', ['POST /api/puzzles', { send: SQUARE, status: 201, body: { id: 'square', name: 'Square', text: 'Print n times n.', shown: SQUARE.shown, secrets: 2 } }], judged('square', 'print n * n', { verdict: 'SOLVED', tests: 3 }), judged('square', 'print 9', { verdict: 'WRONG', passed: 1 })),
        asks('Its solution has to be a program', refuses('POST /api/puzzles', sets({ solution: 'print n *' }), 'solution')),
        asks('And it has to solve the puzzle', ['POST /api/puzzles', { send: sets({ solution: 'print n + 6' }), status: 422, that: isProblem }], [`GET ${at('square')}`, { status: 404 }]),
        asks('Every name is there once', ['POST /api/puzzles', { send: sets({ name: 'two NUMBERS!' }), status: 409, that: isProblem }], judged('two-numbers', 'print a + b', { verdict: 'SOLVED', tests: 5 })),
      ),
      ...careful(
        asks('A puzzle needs a name, a text and both kinds of tests', refuses('POST /api/puzzles', { shown: [], secret: [], solution: 'print 1' }, 'name', 'text', 'shown', 'secret')),
        asks('A test without a result isn’t one', refuses('POST /api/puzzles', sets({ secret: [{ given: { n: 1 } }] }), 'secret[0].prints')),
        asks('Without a solution, there’s one complaint about it', refuses('POST /api/puzzles', sets({ solution: null }), 'solution')),
        asks('A solution without end is a 422 as well', ['POST /api/puzzles', { send: sets({ solution: 'while 1 { n = n }' }), status: 422 }]),
      ),
    ),
    ...step(6,
      ...works(
        asks('Every answer has a number', ['GET /api/puzzles', { that: ({ headers }) => (headers['x-request-id'] ? null : 'The header X-Request-Id is missing.') }], [`GET ${at('nowhere')}`, { status: 404, that: ({ headers }) => (headers['x-request-id'] ? null : 'The header X-Request-Id is missing on a 404. It has to be set before the request goes in.') }]),
        asks('A number that somebody brings is kept', ['GET /api/puzzles', { headers: { 'X-Request-Id': 'ada-7' }, that: ({ headers }) => (headers['x-request-id'] === 'ada-7' ? null : `The header should be ada-7, but it’s ${headers['x-request-id']}.`) }]),
        asks('A novel is turned away at the door', [`POST ${at('two-numbers', '/answers')}`, { send: { by: 'Ada', source: 'x'.repeat(21000) }, status: 413, that: ({ headers }) => (headers['x-request-id'] ? null : 'Even those who are turned away get a number.') }]),
      ),
      ...careful(
        asks('Two requests, two numbers', ['GET /api/puzzles', { keep: (k, r) => { k.first = r.headers['x-request-id'] } }], ['GET /api/puzzles', { that: (r, k) => (r.headers['x-request-id'] !== k.first ? null : `Both requests got the number ${k.first}.`) }]),
        asks('A long, but honest answer may come in', hand('two-numbers', `print a + b${' '.repeat(4900)}`, {})),
      ),
    ),
    ...step(7,
      ...works(
        asks('Whoever needs fewer steps is on top', hand('the-bigger-one', LONG, {}, 'Bo'), hand('the-bigger-one', SMART, {}, 'Ada'), [`GET ${at('the-bigger-one', '/best')}`, { that: ({ body }) => (show(body?.map(p => p.by)) === '["Ada","Bo"]' && body[0].steps === 32 && body[1].steps > 32 ? null : `First Ada with 32 steps, then Bo. But it says ${show(body)}.`) }]),
        asks('Only the best try counts', hand('the-bigger-one', SMART), hand('the-bigger-one', LONG), [`GET ${at('the-bigger-one', '/best')}`, { body: [{ by: 'Ada', steps: 32 }] }]),
      ),
      ...careful(
        asks('A tie is settled by the name', ...['Cleo', 'Ada', 'Bo'].map(by => hand('two-numbers', 'print a + b', {}, by)), [`GET ${at('two-numbers', '/best')}`, { body: ['Ada', 'Bo', 'Cleo'].map(by => ({ by, steps: 20 })) }]),
        asks('Whoever hasn’t solved it isn’t there', hand('two-numbers', 'print a - b'), [`GET ${at('two-numbers', '/best')}`, { body: [] }], hand('countdown', 'while n > 0 { print n n = n - 1 }'), [`GET ${at('two-numbers', '/best')}`, { body: [] }]),
        asks('An unknown puzzle has no ranking', [`GET ${at('nowhere', '/best')}`, { status: 404 }]),
      ),
    ),
    ...tidy(
      ['The judge has never heard of HTTP', (_, files) => !/HttpStatus|ResponseEntity|ProblemDetail|ResponseStatus/.test(files['Judge.java'] ?? ''), 'It gives back a `Report`, and nothing else. Then you can use it anywhere: in a test, at night, or for step 5.'],
      ['The controller doesn’t catch anything', (_, files) => !/\btry\s*\{|ProblemDetail|ResponseStatusException/.test(files['PuzzleController.java'] ?? ''), 'Throw your own exceptions, and let `ApiErrors` turn them into answers.'],
      ['A wrong program isn’t an error of the server', (_, files) => !/NewtException/.test(files['ApiErrors.java'] ?? ''), 'Broken programs are what a judge is there for. Catch the `NewtException` in `Judge`, and make a report of it.'],
    ),
  ],
  hints: [
    'Work through the steps one by one, and open the app in between. It tells you what still comes later.',
    'If a verdict surprises you, think through it as the judge does: which test comes next, what does the program print, and is that the same list? `[]` and `[0]` are different.',
    'If a refusal has no `fields`, look at three places: `@Valid` in front of `@RequestBody`, the labels in the record, and `setProperty("fields", …)` in the handler.',
  ],
  takeaway: 'You run code from strangers, and nothing that they send can surprise you: not wrong answers, not crashes, not endless loops, not novels. That’s what validation and errors are about.',
  ideas: [
    'Newt can draw. Give it back its pen, and make a puzzle out of a picture: draw this star. The judge compares the lines.',
    'Golf in two ways: fewest steps, and shortest program. Add a second ranking by the number of words, and watch how people cheat your rules.',
    'Let nobody hand in more than ten programs a minute. Count in the `Doorman`, and answer 429 with the header `Retry-After`. In module 10 you’ll build exactly that.',
  ],
  interview: [
    ['How do you run code from strangers without getting hurt?', 'Here it’s easy: Newt can only do sums and print. It can’t open files or call anybody. And it’s stopped after 10,000 steps. With real Java or Python you’d need more: a container of its own for each run, no network, and limits for time and memory.'],
    ['Why does a crashing program get status 200?', 'The status is about the request, and that was fine: a program came in, and it was judged. That it’s broken is the result, not a failure of the server. A 500 would wake somebody up at night, for nothing.'],
    ['When do you write a validator of your own, and when do you check in the service?', 'A validator looks at one value and needs nothing else: is this a program? Whether a name is taken depends on what’s stored, and it may change in the next second. Such questions belong to the service.'],
    ['What’s the difference between 400, 409, 413 and 422?', '400: I can’t make sense of this, or it breaks a simple rule. 409: it’s fine, but it doesn’t fit how things are right now. 413: it’s too big, and I haven’t even read it. 422: I understand it, and it still makes no sense, like a puzzle whose own solution fails.'],
    ['Why does the request number get its header before the controller runs?', 'Once the first bytes of an answer have left, its headers are fixed. If you set it afterwards, it works in your test with a short answer, and silently fails in production with a long one.'],
    ['Why is a message made of somebody’s text dangerous in a validator?', 'Messages are templates: `{max}` is replaced, and in old versions even `${…}` was run as code. Whoever put a stranger’s text into `buildConstraintViolationWithTemplate` let them run whatever they liked. So keep your messages fixed.'],
  ],
  home: [file('JudgeTest.java', `class JudgeTest {
  private final Judge judge = new Judge();
  private final Shelf shelf = new Shelf();

  private Report judged(String puzzle, String source) {
    return judge.judge(shelf.find(puzzle).orElseThrow(), source);
  }

  @Test
  void aRightAnswerPassesAllTests() {
    Report report = judged("two-numbers", "print a + b");
    assertEquals(Verdict.SOLVED, report.verdict());
    assertEquals(5, report.passed());
  }

  @Test
  void itStopsAtTheFirstWrongAnswer() {
    Report report = judged("two-numbers", "if a == 2 { print 5 } else { print 6 }");
    assertEquals(Verdict.WRONG, report.verdict());
    assertEquals(2, report.passed());
  }

  @Test
  void aSecretTestStaysSecret() {
    String message = judged("two-numbers", "if a == 1200 { print 7 } else { print a + b }").message();
    assertFalse(message.contains("1200") || message.contains("1234"));
  }

  @Test
  void aCrashIsAVerdict() {
    Report report = judged("two-numbers", "c = a\\nprint c / 0");
    assertEquals(Verdict.BROKEN, report.verdict());
    assertEquals(2, report.line());
  }

  @Test
  void aLoopWithoutEndIsStopped() {
    assertEquals(Verdict.TOO_SLOW, judged("countdown", "while 1 > 0 { n = n + 1 }").verdict());
  }

  @Test
  void onlyRealProgramsMayBeSolutions() {
    CompilesValidator rule = new CompilesValidator();
    assertTrue(rule.isValid("print n * n", null));
    assertFalse(rule.isValid("print n *", null));
  }
}
`)],
}
