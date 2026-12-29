// The build of module 3: a programming language with its own compiler and machine.
import { asks, careful, step, tidy, works } from '../../../checks.js'
import { file } from '../parts.js'
import { GIVEN, SOLUTION, START } from './java.js'
import page from './page.js'

const post = (path, source, want) => [`POST /api/${path}`, { send: { source }, ...want }]
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
/** Runs programs, and compares what they print. A problem is told as it is. */
const prints = (name, ...programs) => asks(name, ...programs.map(([source, ...numbers]) => post('run', source, { that: ({ body }) => (body.problem ? `“${source}” stopped in line ${body.problem.line}: ${body.problem.message}` : same(body.printed, numbers) ? null : `“${source}” should print ${numbers.join(', ')}, but it printed ${body.printed.join(', ') || 'nothing'}.`) })))
const lines = ({ body }) => body.lines.map(l => [l.x1, l.y1, l.x2, l.y2])
const draws = (name, source, ...wanted) => asks(name, post('run', source, { that: r => (r.body.problem ? r.body.problem.message : same(lines(r), wanted) ? null : `“${source}” should draw the lines ${JSON.stringify(wanted)}, but it drew ${JSON.stringify(lines(r))}.`) }))
/** A tree in one line, with brackets around every part. */
const flat = node => (node.parts.length === 2 ? `(${flat(node.parts[0])} ${node.label} ${flat(node.parts[1])})` : node.label)
const grows = (name, ...sums) => asks(name, ...sums.map(([sum, want]) => post('tree', `print ${sum}`, { that: ({ body }) => { const got = flat(body[0].parts[0]); return got === want ? null : `${sum} should become ${want}, but it became ${got}.` } })))
const cuts = (name, source, ...words) => asks(name, post('words', source, { that: ({ body }) => { const got = body.map(w => w.text || 'END'); return same(got, [...words, 'END']) ? null : `“${source}” should become ${words.join(' ')}, and an END. It became ${got.join(' ')}.` } }))
const stops = (name, ...programs) => asks(name, ...programs.map(([source, line, ...hints]) => post('run', source, {
  that: ({ body: { problem } }) => (!problem ? `“${source}” should stop with a problem, but it ran to the end.`
    : problem.line !== line ? `“${source}” goes wrong in line ${line}, but the problem says line ${problem.line}.`
      : hints.every(h => problem.message.includes(h)) ? null : `The message for “${source}” should name ${hints.join(' and ')}, so that people know what’s meant. It was “${problem.message}”.`),
})))

export default {
  page,
  intro: 'You’ve learned a language. Now make one. Newt is small, but it’s real: it has names, choices, loops and functions, a compiler that turns programs into instructions, and a machine that runs them. Java itself works exactly like this. And because numbers are boring, Newt has a pen.',
  steps: [
    'Cut a program into words. In `Lexer.java`, `read(text)` gives a list of tokens: numbers like `12`, names like `size`, and signs like `+`, `(` or `==`. Spaces and new lines only keep words apart. Every token knows its line, counted from 1.',
    'Build a tree for a sum. In `Parser.java`, `expression()` reads `2 + 3 * 4` and returns an `Op` that has another `Op` on its right. `*` and `/` come before `+` and `-`. Those come before `<`, `>` and `==`. Brackets come before everything.',
    'Let it run. In `Compiler.java`, `add` turns `print 2 + 3` into PUSH 2, PUSH 3, ADD, PRINT. In `Machine.java`, `step()` does one instruction, with a stack for the values. After this, `forward 100` draws your first line.',
    'Names. `size = 5` keeps a value, and `size` gets it back. The parser makes an `Assign`, the compiler a STORE or a LOAD, and the machine remembers.',
    'Choices and loops: `if size > 5 { … } else { … }`, `while size > 5 { … }` and `repeat 4 { … }`. For all three, the machine only needs JUMP and JUMP_IF_ZERO.',
    'Functions. `fun tree(size) { … }` says how it’s done, and `tree(60)` does it. Inside, only the function’s own names count. Afterwards the program goes on where it was, with the names it had.',
    'Say what’s wrong, and in which line: a name without a value, a division by zero, a missing bracket, a sign that Newt doesn’t know, a function that doesn’t exist or wants more values, and one that calls itself without end.',
  ],
  tips: [
    'It’s the loop from the stop about reading letter by letter. Look at one character: is it a digit, a letter, a new line, a sign? For a number or a name, go on as long as it lasts, and cut it out. `==` is two characters long, so ask for it before `=`: `text.startsWith("==", at)`.',
    'Write four methods, each a little stronger than the last. `value()` reads a number, a name, or something in brackets. `product()` reads a `value()`, and as long as a `*` or `/` follows, puts it together with the next one. `sum()` does the same with products, and `expression()` compares two sums. For `-5`, take 0 minus 5.',
    'The compiler goes through the tree: first the left side, then the right side, then the sign. In the machine, the right value lies on top, so it comes off first. `<`, `>` and `==` give 1 for yes and 0 for no. `Code.valueOf("PRINT")` finds a code by its name.',
    'In the parser, a statement that begins with a name and goes on with `=` is an `Assign`. In a switch, a longer case ends with `yield`, which gives the value back. In the machine: `names.put(now.name(), stack.pop());`.',
    'When you write a jump forward, you don’t know yet where it goes. So keep its place: `int toEnd = emit(Code.JUMP_IF_ZERO, 0, "");`, compile what it jumps over, and then `landHere(toEnd);`. A `repeat` is a `while` in disguise, which counts down in a name that nobody can write, like `"repeat 1"`.',
    'Compile the function where it stands, and jump over it. Its values wait on the stack, so it begins with a STORE for each input, the last one first. For a CALL, the machine puts the place and the names on a second stack, and starts with an empty map. RETURN takes them off again.',
    'Throw a `NewtException` with the line, wherever you notice something. In the parser, `take("}")` does it for you. In the machine, every instruction knows its line: `now.line()`. For the function without end, look at how many calls are waiting: more than 500 is too many.',
  ],
  given: GIVEN,
  adds: START,
  solution: SOLUTION,
  checks: [
    ...step(1,
      ...works(
        cuts('Numbers, names and signs', 'size = 12 + b2', 'size', '=', '12', '+', 'b2'),
        cuts('Words need no space between them', 'tree(size*3,45){}', 'tree', '(', 'size', '*', '3', ',', '45', ')', '{', '}'),
        cuts('`==` is one sign, and `=` is another', 'a == b = 3==4', 'a', '==', 'b', '=', '3', '==', '4'),
      ),
      ...careful(
        asks('Each word knows what it is, and its line', post('words', 'forward 100\n\nturn 90', { body: [{ kind: 'NAME', text: 'forward', line: 1 }, { kind: 'NUMBER', text: '100', line: 1 }, { kind: 'NAME', text: 'turn', line: 3 }, { kind: 'NUMBER', text: '90', line: 3 }, { kind: 'END', text: '', line: 3 }] })),
        cuts('An empty program has no words', ' \n '),
      ),
    ),
    ...step(2,
      ...works(
        grows('A plus has two sides', ['2 + 3', '(2 + 3)'], ['size + 1', '(size + 1)']),
        grows('Times comes before plus', ['2 + 3 * 4', '(2 + (3 * 4))'], ['2 * 3 + 4', '((2 * 3) + 4)']),
        grows('Brackets come before everything', ['(2 + 3) * 4', '((2 + 3) * 4)'], ['2 * (a - (b + 1))', '(2 * (a - (b + 1)))']),
      ),
      ...careful(
        grows('Equally strong signs go from left to right', ['10 - 3 - 2', '((10 - 3) - 2)'], ['100 / 5 / 2 * 3', '(((100 / 5) / 2) * 3)']),
        grows('Comparing comes last', ['a + 1 < b * 2', '((a + 1) < (b * 2))'], ['a - b == 0', '((a - b) == 0)']),
      ),
    ),
    ...step(3,
      ...works(
        asks('print 2 + 3 becomes five instructions', post('code', 'print 2 + 3', { body: ['PUSH 2', 'PUSH 3', 'ADD', 'PRINT', 'STOP'] })),
        prints('Your language can do sums', ['print 2 + 3 * 4', 14], ['print (2 + 3) * 4', 20], ['print 10 - 3 - 2 print 7 / 2', 5, 3]),
        draws('The pen draws', 'forward 100 turn 90 forward 50', [0, 0, 0, -100], [0, -100, 50, -100]),
      ),
      ...careful(
        prints('Comparing gives 1 or 0', ['print 3 < 4 print 3 > 4 print 3 == 4 print 4 == 4', 1, 0, 0, 1]),
        prints('Numbers can be below zero', ['print -5 print 3 - -2 print -(2 + 2) * 3', -5, 5, -12]),
        asks('The pen changes its colour', post('run', 'color 40 forward 10', { has: { lines: [{ color: 40 }] } })),
      ),
    ),
    ...step(4,
      ...works(
        prints('A name keeps its value', ['size = 5 print size * 2', 10], ['a = 2 b = a + 1 print a * b', 6]),
        prints('A name can get a new value', ['n = 1 n = n + 1 n = n * 10 print n', 20]),
      ),
    ),
    ...step(5,
      ...works(
        prints('if and else', ['if 2 > 1 { print 1 } else { print 2 } print 3', 1, 3], ['if 1 > 2 { print 1 } else { print 2 } print 3', 2, 3]),
        prints('while goes on until it’s wrong', ['n = 3 while n > 0 { print n n = n - 1 } print 9', 3, 2, 1, 9]),
        prints('repeat does it that many times', ['n = 0 repeat 4 { n = n + 10 } print n', 40]),
        draws('Your first square', 'repeat 4 { forward 10 turn 90 }', [0, 0, 0, -10], [0, -10, 10, -10], [10, -10, 10, 0], [10, 0, 0, 0]),
      ),
      ...careful(
        prints('An if doesn’t need an else', ['if 1 > 2 { print 1 } print 3', 3], ['if 1 < 2 { } print 4', 4]),
        prints('A repeat in a repeat', ['n = 0 repeat 3 { repeat 5 { n = n + 1 } n = n + 100 } print n', 315]),
        prints('repeat 0 does nothing', ['repeat 0 { print 1 } repeat -2 { print 2 } print 3', 3]),
      ),
    ),
    ...step(6,
      ...works(
        prints('A function does what it says', ['fun add(a, b) { print a + b } add(2, 3) add(10, 20)', 5, 30], ['fun hi() { print 7 } hi() hi() print 1', 7, 7, 1]),
        prints('It has names of its own', ['a = 1 fun change(b) { a = b * 2 print a } change(5) print a', 10, 1]),
        prints('It may call itself', ['fun down(n) { if n > 0 { print n down(n - 1) print n } } down(3)', 3, 2, 1, 1, 2, 3]),
      ),
      ...careful(
        prints('The values arrive in the right order', ['fun minus(a, b, c) { print a - b - c } minus(100, 20, 3)', 77]),
        prints('It can be called before it’s written', ['fun one() { two(4) } fun two(n) { print n } one()', 4]),
        asks('A whole tree grows', post('run', 'fun tree(size) { if size > 5 { forward size turn -25 tree(size * 3 / 4) turn 50 tree(size * 3 / 4) turn -25 forward -size } } tree(40)', { that: ({ body }) => (body.problem ? body.problem.message : body.lines.length === 254 ? null : `The tree should have 254 lines, but it has ${body.lines.length}.`) })),
      ),
    ),
    ...step(7,
      ...works(
        stops('A name without a value', ['a = 1\nprint b', 2, 'b']),
        stops('A division by zero', ['print 1\nprint 2\nprint 3 / 0', 3]),
        stops('A missing bracket', ['repeat 4 {\n  print 1', 2, '}'], ['print (1 + 2', 1, ')']),
      ),
      ...careful(
        stops('A sign that Newt doesn’t know', ['a = 1\nb = a & 2', 2, '&']),
        stops('A function that doesn’t exist, or wants more', ['print 1\ntree(3)', 2, 'tree'], ['fun add(a, b) { print a + b }\nadd(3)', 2, 'add']),
        stops('A function that calls itself without end', ['fun again() {\n  again()\n}\nagain()', 2, 'again']),
      ),
    ),
    ...tidy(
      ['The machine has never heard of words or trees', (_, files) => !/\b(Token|Kind|Statement|Expression|Lexer|Parser)\b/.test(files['Machine.java'] ?? ''), 'It should only know instructions. Then you could change the whole look of Newt, and the machine would never notice.'],
      ['The compiler names every kind of statement', (_, files) => !/default\s*->\s*throw/.test(files['Compiler.java'] ?? ''), 'Take out the `default` that you began with. The interface is sealed, so Java will tell you if you’ve forgotten a kind.'],
      ['The parser doesn’t do any sums', (_, files) => !/\.value\(\)\s*[-+*/]|\bCode\b/.test(files['Parser.java'] ?? ''), 'It only builds the tree. Working things out is the machine’s job.'],
    ),
  ],
  hints: [
    'Look at the page while you work. “The words”, “The tree” and “The machine” show you what each of your classes made of the program, so you can see where it goes wrong.',
    'If a sum comes out wrong, compare the order. For `10 - 3`, the stack holds 10 with a 3 on top. So the first `pop()` is the right side.',
    'If a loop never ends or skips too much, read the instructions on the page, and follow the jumps with your finger. Every number after a JUMP is a place in that list.',
  ],
  takeaway: 'Text, words, tree, instructions, machine. Java, Python and JavaScript all go this way. From now on, no compiler will ever look like magic to you.',
  ideas: [
    'Let functions give something back: `return a + b`, and `print add(2, 3)`. The value simply stays on the stack. Then you can write `fib(20)`.',
    'Make the compiler clever: `2 * 3` never changes, so put PUSH 6 in place of three instructions. Real compilers do that, and call it constant folding.',
    'Add a word of your own: `jump 50` moves the pen without drawing, or `random 100` brings some chaos into your trees. You’ll be surprised how few lines it takes.',
  ],
  interview: [
    ['What happens between the text of a program and the moment it runs?', 'A lexer cuts it into words. A parser builds a tree from them, which settles what belongs together. A compiler goes through the tree and writes instructions. A machine, a real one or a program like the JVM, runs those one by one.'],
    ['Why a tree? Couldn’t you just run the words from left to right?', 'Then 2 + 3 * 4 would be 20. In a text, everything stands side by side. In the tree, what belongs together hangs together, so the order of the sums is settled once and for all.'],
    ['What’s a stack, and why does the machine need two?', 'What was put on last comes off first. One stack holds values that wait for their sign, like the 2 while 3 * 4 is worked out. The other remembers for every call where to go on, and with which names. That’s why a function can call itself.'],
    ['What’s the difference between an enum, a record and a sealed interface?', 'An enum is a fixed list of values. A record is a small object made of a few facts. A sealed interface says that something is one of a few kinds, and each kind can be a record with facts of its own. A switch over it has to cover them all.'],
    ['How do you stop a program that never ends?', 'You can’t know beforehand: nobody can write a program that finds out for every other program. So you count. Newt stops after 40,000 steps and 500 calls. Servers do the same with time limits.'],
  ],
  home: [file('NewtTest.java', `class NewtTest {

  @Test
  void timesComesBeforePlus() {
    assertEquals(List.of(14, 20), Newt.run("print 2 + 3 * 4 print (2 + 3) * 4").printed());
  }

  @Test
  void aSumBecomesInstructions() {
    List<String> code = Newt.compile("print 2 + 3").code().stream().map(Instruction::shown).toList();
    assertEquals(List.of("PUSH 2", "PUSH 3", "ADD", "PRINT", "STOP"), code);
  }

  @Test
  void loopsAndChoices() {
    assertEquals(List.of(3, 2, 1), Newt.run("n = 3 while n > 0 { print n n = n - 1 }").printed());
    assertEquals(List.of(40), Newt.run("n = 0 repeat 4 { n = n + 10 } print n").printed());
  }

  @Test
  void aFunctionMayCallItself() {
    assertEquals(List.of(3, 2, 1, 1, 2, 3), Newt.run("fun down(n) { if n > 0 { print n down(n - 1) print n } } down(3)").printed());
  }

  @Test
  void aProblemKnowsItsLine() {
    Newt.Result result = Newt.run("a = 1\\nprint b");
    assertEquals(2, result.problem().line());
    assertTrue(result.problem().message().contains("b"));
  }

  @Test
  void aLoopWithoutEndIsStopped() {
    assertEquals(Newt.LIMIT, Newt.run("while 1 > 0 { n = 1 }").steps());
  }
}
`)],
}
