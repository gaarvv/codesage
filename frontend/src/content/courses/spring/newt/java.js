// The Java of the learner's own language: what's given, what they begin with, and the answer.
import { file } from '../parts.js'

export const GIVEN = [
  file('Token.java', `/** What a word can be. END comes after the last one, so that nobody runs off the end. */
enum Kind { NUMBER, NAME, SIGN, END }

/** One word of a program, and the line it stands on. */
record Token(Kind kind, String text, int line) {

  int number() {
    try {
      return Integer.parseInt(text);
    } catch (NumberFormatException e) {
      throw new NewtException(line, "The number " + text + " is too big.");
    }
  }

  /** How to talk about this word in a message. */
  String shown() {
    return kind == Kind.END ? "the end" : text;
  }
}
`),
  file('Tree.java', `/** Something that has a value: 5, or size, or size + 5. */
sealed interface Expression {}

record Num(int value) implements Expression {}

record Name(String name) implements Expression {}

/** Two values and a sign between them: + - * / < > == */
record Op(String sign, Expression left, Expression right) implements Expression {}

/** Something to do. */
sealed interface Statement {
  int line();
}

/** print, forward, turn or color, with a value. */
record Do(int line, String what, Expression value) implements Statement {}

/** size = 5 */
record Assign(int line, String name, Expression value) implements Statement {}

/** if size > 5 { … } else { … }. Without an else, otherwise is empty. */
record If(int line, Expression test, List<Statement> then, List<Statement> otherwise) implements Statement {}

/** while size > 5 { … } */
record While(int line, Expression test, List<Statement> body) implements Statement {}

/** repeat 4 { … } */
record Repeat(int line, Expression times, List<Statement> body) implements Statement {}

/** fun tree(size, angle) { … } */
record Fun(int line, String name, List<String> inputs, List<Statement> body) implements Statement {}

/** tree(80, 25) */
record Call(int line, String name, List<Expression> values) implements Statement {}
`),
  file('Program.java', `/** All that the machine can do. */
enum Code { PUSH, LOAD, STORE, ADD, SUBTRACT, MULTIPLY, DIVIDE, LESS, MORE, SAME, JUMP, JUMP_IF_ZERO, CALL, RETURN, PRINT, FORWARD, TURN, COLOR, STOP }

/** One instruction. Most need only a number or a name, or neither. */
record Instruction(int line, Code code, int number, String name) {

  String shown() {
    return switch (code) {
      case PUSH, JUMP, JUMP_IF_ZERO -> code + " " + number;
      case LOAD, STORE -> code + " " + name;
      case CALL -> code + " " + name + " " + number;
      default -> code.toString();
    };
  }
}

/** Where a function starts, and how many values it wants. */
record Start(int at, int inputs) {}

/** A finished program: its instructions, and where each function starts. */
record Program(List<Instruction> code, Map<String, Start> starts) {}
`),
  file('NewtException.java', `/** Something is wrong with a program. Whoever wrote it wants to know where. */
class NewtException extends RuntimeException {
  private final int line;

  NewtException(int line, String message) {
    super(message);
    this.line = line;
  }

  int line() {
    return line;
  }
}
`),
  file('Paper.java', `/** The paper with the pen on it. The pen starts in the middle and looks up. */
class Paper {
  record Line(double x1, double y1, double x2, double y2, int color) {}

  private final List<Integer> printed = new ArrayList<>();
  private final List<Line> lines = new ArrayList<>();
  private double x = 0;
  private double y = 0;
  private int angle = 0;
  private int color = 150;

  void print(int number) {
    printed.add(number);
  }

  void forward(int steps) {
    double toX = x + steps * Math.sin(Math.toRadians(angle));
    double toY = y - steps * Math.cos(Math.toRadians(angle));
    lines.add(new Line(round(x), round(y), round(toX), round(toY), color));
    x = toX;
    y = toY;
  }

  void turn(int degrees) {
    angle = (angle + degrees) % 360;
  }

  void color(int number) {
    color = number;
  }

  List<Integer> printed() {
    return printed;
  }

  List<Line> lines() {
    return lines;
  }

  private static double round(double number) {
    return Math.round(number * 100) / 100.0;
  }
}
`),
  file('Newt.java', `/** Puts the four parts in a row: text, words, tree, instructions, and off it goes. */
class Newt {
  static final int LIMIT = 40_000;

  record Problem(int line, String message) {}
  record Result(List<Integer> printed, List<Paper.Line> lines, int steps, Problem problem) {}
  record Moment(int at, List<Integer> stack, Map<String, Integer> names) {}

  static List<Statement> tree(String source) {
    return new Parser(Lexer.read(source)).program();
  }

  static Program compile(String source) {
    return Compiler.compile(tree(source));
  }

  static Result run(String source) {
    Paper paper = new Paper();
    int steps = 0;
    try {
      Machine machine = new Machine(compile(source), paper);
      while (machine.step()) {
        steps++;
        if (steps == LIMIT) {
          throw new NewtException(machine.line(), "Still not finished after " + LIMIT + " steps. Does this loop ever end?");
        }
      }
      return new Result(paper.printed(), paper.lines(), steps, null);
    } catch (NewtException e) {
      return new Result(paper.printed(), paper.lines(), steps, new Problem(e.line(), e.getMessage()));
    }
  }

  /** The first steps, one by one, with everything the machine has in its hands. */
  static List<Moment> watch(String source) {
    List<Moment> moments = new ArrayList<>();
    Machine machine = new Machine(compile(source), new Paper());
    moments.add(new Moment(machine.at(), machine.stack(), machine.names()));
    while (moments.size() < 400 && machine.step()) {
      moments.add(new Moment(machine.at(), machine.stack(), machine.names()));
    }
    return moments;
  }
}
`),
  file('Desk.java', `record Source(String source) {}

/** A part of the tree, ready to be drawn. */
record Node(String label, List<Node> parts) {}

@RestController
@RequestMapping("/api")
class Desk {

  @PostMapping("/run")
  Newt.Result run(@RequestBody Source sent) {
    return Newt.run(sent.source());
  }

  @PostMapping("/words")
  List<Token> words(@RequestBody Source sent) {
    return Lexer.read(sent.source());
  }

  @PostMapping("/tree")
  List<Node> tree(@RequestBody Source sent) {
    return nodes(Newt.tree(sent.source()));
  }

  @PostMapping("/code")
  List<String> code(@RequestBody Source sent) {
    return Newt.compile(sent.source()).code().stream().map(Instruction::shown).toList();
  }

  @PostMapping("/watch")
  List<Newt.Moment> watch(@RequestBody Source sent) {
    return Newt.watch(sent.source());
  }

  @ExceptionHandler(NewtException.class)
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  Newt.Problem wrong(NewtException e) {
    return new Newt.Problem(e.line(), e.getMessage());
  }

  private static List<Node> nodes(List<Statement> statements) {
    return statements.stream().map(Desk::node).toList();
  }

  private static Node node(Statement statement) {
    return switch (statement) {
      case Do d -> new Node(d.what(), List.of(node(d.value())));
      case Assign a -> new Node(a.name() + " =", List.of(node(a.value())));
      case If i -> new Node("if", List.of(node(i.test()), new Node("then", nodes(i.then())), new Node("else", nodes(i.otherwise()))));
      case While w -> new Node("while", List.of(node(w.test()), new Node("do", nodes(w.body()))));
      case Repeat r -> new Node("repeat", List.of(node(r.times()), new Node("do", nodes(r.body()))));
      case Fun f -> new Node("fun " + f.name() + "(" + String.join(", ", f.inputs()) + ")", nodes(f.body()));
      case Call c -> new Node(c.name() + "()", c.values().stream().map(Desk::node).toList());
    };
  }

  private static Node node(Expression expression) {
    return switch (expression) {
      case Num n -> new Node("" + n.value(), List.of());
      case Name n -> new Node(n.name(), List.of());
      case Op o -> new Node(o.sign(), List.of(node(o.left()), node(o.right())));
    };
  }
}
`),
]

const PARSER_END = `
  /** The word we're at. */
  private Token peek() {
    return tokens.get(position);
  }

  /** Is this the word we're at? */
  private boolean is(String text) {
    return peek().text().equals(text);
  }

  /** The word we're at, and on to the next one. */
  private Token next() {
    Token token = peek();
    if (token.kind() != Kind.END) {
      position++;
    }
    return token;
  }

  /** Goes past a word that has to stand here. */
  private void take(String text) {
    Token token = next();
    if (!token.text().equals(text)) {
      throw new NewtException(token.line(), "I expected " + text + " here, not " + token.shown() + ".");
    }
  }
}
`
const PARSER_START = `/** Turns words into a tree. */
class Parser {
  private final List<Token> tokens;
  private int position = 0;

  Parser(List<Token> tokens) {
    this.tokens = tokens;
  }

  List<Statement> program() {
    List<Statement> statements = new ArrayList<>();
    while (peek().kind() != Kind.END) {
      statements.add(statement());
    }
    return statements;
  }
`
const COMPILER_START = `/** Turns a tree into a list of instructions. */
class Compiler {
  private final List<Instruction> code = new ArrayList<>();
  private final Map<String, Start> starts = new HashMap<>();
  private int line = 1;
`
const COMPILER_MIDDLE = `
  static Program compile(List<Statement> statements) {
    Compiler compiler = new Compiler();
    compiler.all(statements);
    compiler.emit(Code.STOP, 0, "");
    return new Program(compiler.code, compiler.starts);
  }

  private void all(List<Statement> statements) {
    for (Statement statement : statements) {
      line = statement.line();
      add(statement);
    }
  }
`
const COMPILER_END = `
  /** Adds an instruction, and says at which place it stands. */
  private int emit(Code what, int number, String name) {
    code.add(new Instruction(line, what, number, name));
    return code.size() - 1;
  }

  /** Lets a jump that was added earlier lead to here. */
  private void landHere(int place) {
    Instruction jump = code.get(place);
    code.set(place, new Instruction(jump.line(), jump.code(), code.size(), ""));
  }
}
`
const MACHINE_START = `/** Runs the instructions, one after the other. */
class Machine {
  private final Program program;
  private final Paper paper;
  private final Deque<Integer> stack = new ArrayDeque<>();
  private Map<String, Integer> names = new HashMap<>();
  private int at = 0;
`
const MACHINE_MIDDLE = `
  Machine(Program program, Paper paper) {
    this.program = program;
    this.paper = paper;
  }
`
const MACHINE_END = `
  int at() {
    return at;
  }

  int line() {
    return program.code().get(at).line();
  }

  List<Integer> stack() {
    return List.copyOf(stack);
  }

  Map<String, Integer> names() {
    return Map.copyOf(names);
  }
}
`

export const START = {
  'Lexer.java': `/** Cuts a program into words. */
class Lexer {

  static List<Token> read(String text) {
    List<Token> tokens = new ArrayList<>();
    int line = 1;
    int at = 0;

    tokens.add(new Token(Kind.END, "", line));
    return tokens;
  }
}
`,
  'Parser.java': `${PARSER_START}
  private Statement statement() {
    Token word = next();
    return switch (word.text()) {
      case "print", "forward", "turn", "color" -> new Do(word.line(), word.text(), expression());
      default -> throw new NewtException(word.line(), "I don't know what to do with " + word.shown() + ".");
    };
  }

  private Expression expression() {
    return new Num(next().number());
  }
${PARSER_END}`,
  'Compiler.java': `${COMPILER_START}${COMPILER_MIDDLE}
  private void add(Statement statement) {
    switch (statement) {
      default -> throw new NewtException(line, "The compiler doesn't know this yet.");
    }
  }

  private void add(Expression expression) {
  }
${COMPILER_END}`,
  'Machine.java': `${MACHINE_START}${MACHINE_MIDDLE}
  /** Does one instruction. Answers false when the program is over. */
  boolean step() {
    Instruction now = program.code().get(at);
    at++;
    switch (now.code()) {
      case PUSH -> stack.push(now.number());
      default -> {
        return false;
      }
    }
    return true;
  }
${MACHINE_END}`,
}

export const SOLUTION = {
  'Lexer.java': `/** Cuts a program into words. */
class Lexer {

  static List<Token> read(String text) {
    List<Token> tokens = new ArrayList<>();
    int line = 1;
    int at = 0;
    while (at < text.length()) {
      char c = text.charAt(at);
      int start = at;
      at++;
      if (c == '\\n') {
        line++;
      } else if (Character.isDigit(c)) {
        while (at < text.length() && Character.isDigit(text.charAt(at))) {
          at++;
        }
        tokens.add(new Token(Kind.NUMBER, text.substring(start, at), line));
      } else if (Character.isLetter(c)) {
        while (at < text.length() && Character.isLetterOrDigit(text.charAt(at))) {
          at++;
        }
        tokens.add(new Token(Kind.NAME, text.substring(start, at), line));
      } else if (text.startsWith("==", start)) {
        at++;
        tokens.add(new Token(Kind.SIGN, "==", line));
      } else if ("+-*/<>=(){},".indexOf(c) >= 0) {
        tokens.add(new Token(Kind.SIGN, text.substring(start, at), line));
      } else if (!Character.isWhitespace(c)) {
        throw new NewtException(line, "I don't know the character " + c + ".");
      }
    }
    tokens.add(new Token(Kind.END, "", line));
    return tokens;
  }
}
`,
  'Parser.java': `${PARSER_START}
  private Statement statement() {
    Token word = next();
    int line = word.line();
    return switch (word.text()) {
      case "print", "forward", "turn", "color" -> new Do(line, word.text(), expression());
      case "if" -> {
        Expression test = expression();
        List<Statement> then = block();
        List<Statement> otherwise = List.of();
        if (is("else")) {
          next();
          otherwise = block();
        }
        yield new If(line, test, then, otherwise);
      }
      case "while" -> new While(line, expression(), block());
      case "repeat" -> new Repeat(line, expression(), block());
      case "fun" -> new Fun(line, name(), inputs(), block());
      default -> {
        if (word.kind() == Kind.NAME && is("=")) {
          next();
          yield new Assign(line, word.text(), expression());
        }
        if (word.kind() == Kind.NAME && is("(")) {
          yield new Call(line, word.text(), values());
        }
        throw new NewtException(line, "I don't know what to do with " + word.shown() + ".");
      }
    };
  }

  private List<Statement> block() {
    take("{");
    List<Statement> statements = new ArrayList<>();
    while (!is("}") && peek().kind() != Kind.END) {
      statements.add(statement());
    }
    take("}");
    return statements;
  }

  /** The names between the brackets, where a function is written. */
  private List<String> inputs() {
    List<String> names = new ArrayList<>();
    take("(");
    while (!is(")")) {
      if (!names.isEmpty()) {
        take(",");
      }
      names.add(name());
    }
    take(")");
    return names;
  }

  /** The values between the brackets, where a function is called. */
  private List<Expression> values() {
    List<Expression> values = new ArrayList<>();
    take("(");
    while (!is(")")) {
      if (!values.isEmpty()) {
        take(",");
      }
      values.add(expression());
    }
    take(")");
    return values;
  }

  private String name() {
    Token token = next();
    if (token.kind() != Kind.NAME) {
      throw new NewtException(token.line(), "I expected a name here, not " + token.shown() + ".");
    }
    return token.text();
  }

  private Expression expression() {
    Expression left = sum();
    if (is("<") || is(">") || is("==")) {
      return new Op(next().text(), left, sum());
    }
    return left;
  }

  private Expression sum() {
    Expression left = product();
    while (is("+") || is("-")) {
      left = new Op(next().text(), left, product());
    }
    return left;
  }

  private Expression product() {
    Expression left = value();
    while (is("*") || is("/")) {
      left = new Op(next().text(), left, value());
    }
    return left;
  }

  private Expression value() {
    Token token = next();
    if (token.kind() == Kind.NUMBER) {
      return new Num(token.number());
    }
    if (token.kind() == Kind.NAME) {
      return new Name(token.text());
    }
    if (token.text().equals("-")) {
      return new Op("-", new Num(0), value());
    }
    if (token.text().equals("(")) {
      Expression inside = expression();
      take(")");
      return inside;
    }
    throw new NewtException(token.line(), "I expected a value here, not " + token.shown() + ".");
  }
${PARSER_END}`,
  'Compiler.java': `${COMPILER_START}  private int loops = 0;
${COMPILER_MIDDLE}
  private void add(Statement statement) {
    switch (statement) {
      case Do it -> {
        add(it.value());
        emit(Code.valueOf(it.what().toUpperCase()), 0, "");
      }
      case Assign it -> {
        add(it.value());
        emit(Code.STORE, 0, it.name());
      }
      case If it -> {
        add(it.test());
        int toElse = emit(Code.JUMP_IF_ZERO, 0, "");
        all(it.then());
        int toEnd = emit(Code.JUMP, 0, "");
        landHere(toElse);
        all(it.otherwise());
        landHere(toEnd);
      }
      case While it -> {
        int start = code.size();
        add(it.test());
        int toEnd = emit(Code.JUMP_IF_ZERO, 0, "");
        all(it.body());
        emit(Code.JUMP, start, "");
        landHere(toEnd);
      }
      case Repeat it -> repeat(it);
      case Fun it -> {
        int over = emit(Code.JUMP, 0, "");
        starts.put(it.name(), new Start(code.size(), it.inputs().size()));
        for (String input : it.inputs().reversed()) {
          emit(Code.STORE, 0, input);
        }
        all(it.body());
        emit(Code.RETURN, 0, "");
        landHere(over);
      }
      case Call it -> {
        for (Expression value : it.values()) {
          add(value);
        }
        emit(Code.CALL, it.values().size(), it.name());
      }
    }
  }

  /** A repeat is a while in disguise: it counts down in a name that nobody can write. */
  private void repeat(Repeat it) {
    loops++;
    String count = "repeat " + loops;
    Expression left = new Name(count);
    List<Statement> body = new ArrayList<>(it.body());
    body.add(new Assign(it.line(), count, new Op("-", left, new Num(1))));
    add(new Assign(it.line(), count, it.times()));
    add(new While(it.line(), new Op(">", left, new Num(0)), body));
  }

  private void add(Expression expression) {
    switch (expression) {
      case Num it -> emit(Code.PUSH, it.value(), "");
      case Name it -> emit(Code.LOAD, 0, it.name());
      case Op it -> {
        add(it.left());
        add(it.right());
        emit(codeOf(it.sign()), 0, "");
      }
    }
  }

  private static Code codeOf(String sign) {
    return switch (sign) {
      case "+" -> Code.ADD;
      case "-" -> Code.SUBTRACT;
      case "*" -> Code.MULTIPLY;
      case "/" -> Code.DIVIDE;
      case "<" -> Code.LESS;
      case ">" -> Code.MORE;
      default -> Code.SAME;
    };
  }
${COMPILER_END}`,
  'Machine.java': `${MACHINE_START.replace('/** Runs', '/** Where to go back to after a function, and the names from before it. */\nrecord Frame(int at, Map<String, Integer> names) {}\n\n/** Runs')}  private final Deque<Frame> frames = new ArrayDeque<>();
${MACHINE_MIDDLE}
  /** Does one instruction. Answers false when the program is over. */
  boolean step() {
    Instruction now = program.code().get(at);
    at++;
    switch (now.code()) {
      case PUSH -> stack.push(now.number());
      case LOAD -> {
        if (!names.containsKey(now.name())) {
          throw new NewtException(now.line(), now.name() + " has no value yet.");
        }
        stack.push(names.get(now.name()));
      }
      case STORE -> names.put(now.name(), stack.pop());
      case ADD, SUBTRACT, MULTIPLY, DIVIDE, LESS, MORE, SAME -> {
        int right = stack.pop();
        int left = stack.pop();
        stack.push(calculate(now, left, right));
      }
      case JUMP -> at = now.number();
      case JUMP_IF_ZERO -> {
        if (stack.pop() == 0) {
          at = now.number();
        }
      }
      case CALL -> call(now);
      case RETURN -> {
        Frame back = frames.pop();
        at = back.at();
        names = back.names();
      }
      case PRINT -> paper.print(stack.pop());
      case FORWARD -> paper.forward(stack.pop());
      case TURN -> paper.turn(stack.pop());
      case COLOR -> paper.color(stack.pop());
      case STOP -> {
        return false;
      }
    }
    return true;
  }

  private void call(Instruction now) {
    Start start = program.starts().get(now.name());
    if (start == null) {
      throw new NewtException(now.line(), "There's no function called " + now.name() + ".");
    }
    if (start.inputs() != now.number()) {
      throw new NewtException(now.line(), now.name() + " wants " + start.inputs() + " values, but got " + now.number() + ".");
    }
    if (frames.size() == 500) {
      throw new NewtException(now.line(), now.name() + " calls itself again and again. When does it stop?");
    }
    frames.push(new Frame(at, names));
    names = new HashMap<>();
    at = start.at();
  }

  private static int calculate(Instruction now, int left, int right) {
    return switch (now.code()) {
      case ADD -> left + right;
      case SUBTRACT -> left - right;
      case MULTIPLY -> left * right;
      case DIVIDE -> {
        if (right == 0) {
          throw new NewtException(now.line(), "Nobody can divide by zero.");
        }
        yield left / right;
      }
      case LESS -> left < right ? 1 : 0;
      case MORE -> left > right ? 1 : 0;
      default -> left == right ? 1 : 0;
    };
  }
${MACHINE_END}`,
}
