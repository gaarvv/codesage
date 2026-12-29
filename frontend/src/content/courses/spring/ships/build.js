// The build of module 2: a game server for Battleships, with a robot that shoots back.
import { asks, careful, gives, status, step, tidy, works } from '../../../checks.js'
import { file } from '../parts.js'
import page from './page.js'

// Where everything lies in game 7. The same number always gives the same game.
const YOURS = [['Carrier', 'C6 D6 E6 F6 G6'], ['Battleship', 'A1 B1 C1 D1'], ['Cruiser', 'C3 D3 E3'], ['Submarine', 'F3 F4 F5'], ['Destroyer', 'G9 H9']]
const ROBOTS = [['Carrier', 'C3 C4 C5 C6 C7'], ['Battleship', 'F9 G9 H9 I9'], ['Cruiser', 'J5 J6 J7'], ['Submarine', 'H3 H4 H5'], ['Destroyer', 'E8 F8']]
const ships = list => list.map(([name, squares]) => ({ name, squares: squares.split(' ') }))
const [CARRIER, BATTLESHIP, CRUISER, SUBMARINE, DESTROYER] = ROBOTS.map(([, squares]) => squares.split(' '))
const SEA = [...'ABCDEFGHIJ'].flatMap(row => Array.from({ length: 10 }, (_, i) => `${row}${i + 1}`))
const WATER = SEA.filter(s => !ROBOTS.some(([, squares]) => squares.split(' ').includes(s)))

const START = ['POST /api/games', { send: { number: 7 }, status: 201 }]
const shot = (square, want = {}) => ['POST /api/games/1/shots', { send: { square }, ...want }]
const hits = (square, result) => shot(square, { has: { yours: { square, result } } })
const FLEET = [{ name: 'Tug', squares: ['A1', 'A2'] }, { name: 'Ferry', squares: ['C5', 'D5', 'E5'] }]
const result = (name, ...cases) => asks(name, ...cases.map(([shots, square, want]) => ['POST /look/result', { send: { ships: FLEET, shots: [...shots, square], square }, body: { result: want } }]))
const aims = (name, shots, that) => asks(name, ['POST /look/aim', { send: shots.map(([square, result]) => ({ square, result })), that: ({ body }) => that(body?.square) }])

export default {
  page,
  intro: 'Every online game has a server like the one you’re about to build. The browser only draws. The server knows where the ships are, decides who hit what, and never tells more than it should. You play against a robot, and at the end you make it clever.',
  steps: [
    'What did a shot do? In `Rules.java`, `result(square, ships, shots)` answers `miss`, `hit` or `sunk`. `shots` has every square that was shot at, this one as well. A ship is sunk when all of its squares were hit. `left(ships, shots)` counts the ships that aren’t sunk.',
    'Start a game. `POST /api/games` with `{ "number": 7 }` puts a new `Game` in the map, with ids from 1, and answers 201 with a `GameView`. `GET /api/games/{id}` answers with the same, or with 404. A `GameView` shows a player everything they may know. The robot’s ships aren’t part of that.',
    'Shoot. `POST /api/games/{id}/shots` with `{ "square": "B4" }` answers with a `Round`: your shot, and the one the robot fires back. Keep both in the game. When your shot sinks the last ship, the robot has nothing left to shoot with, so `robots` is `null`.',
    'Say no, with the right number. A game that isn’t there is a 404. A square that isn’t on the board is a 400. A square you’ve had already, or a shot when somebody has won, is a 409.',
    'Look back, and give up. `GET /api/games/{id}/shots` lists your shots, and `?result=hit` only those with that result. `DELETE /api/games/{id}` ends a game with 204, and after that it’s gone.',
    'Make the robot clever. In `Robot.java`, `aim(shots)` picks the next square from what the robot has shot so far. Next to a square with a `hit`, there’s probably more of the ship. Otherwise pick one at random, but never one it has had already.',
  ],
  tips: [
    'Loop over the ships. The first one with `ship.squares().contains(square)` was hit. `shots.containsAll(ship.squares())` tells you whether all of it is gone.',
    '`Fleet.yours(number)` and `Fleet.robots(number)` place the ships. `GameView.of(game)` turns a game into what a player may see. `Rules.left` does the counting, and `winner` is `null` as long as both have ships.',
    'Work out the result first, then add the shot. To give `Rules` all squares, `Game.squares(shots)` helps. Do the same for the robot, with `Robot.aim(game.robotShots())` as its square and your ships as the target.',
    'Looking up a game and saying 404 happens four times. Write it once: `private Game find(int id)`, which does `throw new ResponseStatusException(HttpStatus.NOT_FOUND)` if there’s none. The same exception works for the other two numbers. `Sea.SQUARES` has every square there is.',
    '`@RequestParam(required = false) String result` may be `null`. One filter can do both: `result == null || shot.result().equals(result)`.',
    '`Sea.around("B4")` gives the squares next to B4. For the rest, make a list of the squares that weren’t tried, and take the one at `new Random().nextInt(list.size())`.',
  ],
  adds: {
    'Rules.java': 'class Rules {\n\n  static String result(String square, List<Ship> ships, List<String> shots) {\n    return "miss";\n  }\n\n  static int left(List<Ship> ships, List<String> shots) {\n    return ships.size();\n  }\n}\n',
    'GameController.java': '@RestController\n@RequestMapping("/api/games")\nclass GameController {\n  private final Map<Integer, Game> games = new HashMap<>();\n  private int nextId = 1;\n\n}\n',
    'GameView.java': 'record GameView(int id, int number, List<Ship> yours, List<Shot> yourShots, List<Shot> robotShots, int yoursLeft, int robotsLeft, String winner) {\n\n  static GameView of(Game game) {\n    return null;\n  }\n}\n',
    'Robot.java': 'class Robot {\n\n  static String aim(List<Shot> shots) {\n    return Sea.SQUARES.get(shots.size());\n  }\n}\n',
  },
  given: [
    file('Game.java', `/** Everything about one game. The two lists of shots grow while it's played. */
record Game(int id, int number, List<Ship> yours, List<Ship> robots, List<Shot> yourShots, List<Shot> robotShots) {

  /** Only the squares of some shots. */
  static List<String> squares(List<Shot> shots) {
    return shots.stream().map(Shot::square).toList();
  }
}
`),
    file('Records.java', `/** What comes in when somebody starts a game. The same number gives the same game. */
record NewGame(int number) {}

/** What comes in when somebody shoots. */
record Aim(String square) {}

record Ship(String name, List<String> squares) {}

/** A square and what happened there: miss, hit or sunk. */
record Shot(String square, String result) {}

/** One turn: your shot, and the one that came back. */
record Round(Shot yours, Shot robots) {}
`),
    file('Sea.java', `/** The board: ten rows from A to J, ten columns from 1 to 10. */
class Sea {
  static final int SIZE = 10;
  static final String ROWS = "ABCDEFGHIJ";
  static final List<String> SQUARES = all();

  static String name(int row, int column) {
    return ROWS.substring(row, row + 1) + (column + 1);
  }

  /** The squares above, right, below and left of one, as far as they're on the board. */
  static List<String> around(String square) {
    int row = ROWS.indexOf(square.charAt(0));
    int column = Integer.parseInt(square.substring(1)) - 1;
    List<String> around = new ArrayList<>();
    if (row > 0) around.add(name(row - 1, column));
    if (column < SIZE - 1) around.add(name(row, column + 1));
    if (row < SIZE - 1) around.add(name(row + 1, column));
    if (column > 0) around.add(name(row, column - 1));
    return around;
  }

  private static List<String> all() {
    List<String> all = new ArrayList<>();
    for (int row = 0; row < SIZE; row++) {
      for (int column = 0; column < SIZE; column++) {
        all.add(name(row, column));
      }
    }
    return List.copyOf(all);
  }
}
`),
    file('Fleet.java', `/** Places five ships at random. The same number always gives the same places, so you and a friend can play the same game. */
class Fleet {
  static final List<String> NAMES = List.of("Carrier", "Battleship", "Cruiser", "Submarine", "Destroyer");
  static final List<Integer> LENGTHS = List.of(5, 4, 3, 3, 2);

  static List<Ship> yours(int number) {
    return place(new Random(number));
  }

  static List<Ship> robots(int number) {
    return place(new Random(number + 1_000_000));
  }

  private static List<Ship> place(Random random) {
    List<Ship> ships = new ArrayList<>();
    List<String> taken = new ArrayList<>();
    for (int i = 0; i < NAMES.size(); i++) {
      List<String> squares = line(random, LENGTHS.get(i));
      while (!Collections.disjoint(squares, taken)) {
        squares = line(random, LENGTHS.get(i));
      }
      taken.addAll(squares);
      ships.add(new Ship(NAMES.get(i), squares));
    }
    return ships;
  }

  private static List<String> line(Random random, int length) {
    boolean across = random.nextInt(2) == 0;
    int start = random.nextInt(Sea.SIZE - length + 1);
    int other = random.nextInt(Sea.SIZE);
    List<String> squares = new ArrayList<>();
    for (int i = start; i < start + length; i++) {
      squares.add(across ? Sea.name(other, i) : Sea.name(i, other));
    }
    return squares;
  }
}
`),
    file('Look.java', `/** Lets you try the rules and the robot without playing a whole game. */
@RestController
@RequestMapping("/look")
class Look {
  record Question(List<Ship> ships, List<String> shots, String square) {}

  @PostMapping("/result")
  Map<String, String> result(@RequestBody Question q) {
    return Map.of("result", Rules.result(q.square(), q.ships(), q.shots()));
  }

  @PostMapping("/left")
  Map<String, Integer> left(@RequestBody Question q) {
    return Map.of("left", Rules.left(q.ships(), q.shots()));
  }

  @PostMapping("/aim")
  Map<String, String> aim(@RequestBody List<Shot> shots) {
    return Map.of("square", Robot.aim(shots));
  }
}
`),
  ],
  solution: {
    'Rules.java': `class Rules {

  static String result(String square, List<Ship> ships, List<String> shots) {
    for (Ship ship : ships) {
      if (ship.squares().contains(square)) {
        return isSunk(ship, shots) ? "sunk" : "hit";
      }
    }
    return "miss";
  }

  static int left(List<Ship> ships, List<String> shots) {
    int left = 0;
    for (Ship ship : ships) {
      if (!isSunk(ship, shots)) {
        left++;
      }
    }
    return left;
  }

  static boolean isSunk(Ship ship, List<String> shots) {
    return shots.containsAll(ship.squares());
  }
}
`,
    'GameView.java': `/** What a player may know. The robot's ships are missing on purpose. */
record GameView(int id, int number, List<Ship> yours, List<Shot> yourShots, List<Shot> robotShots, int yoursLeft, int robotsLeft, String winner) {

  static GameView of(Game game) {
    int yoursLeft = Rules.left(game.yours(), Game.squares(game.robotShots()));
    int robotsLeft = Rules.left(game.robots(), Game.squares(game.yourShots()));
    String winner = null;
    if (robotsLeft == 0) {
      winner = "you";
    } else if (yoursLeft == 0) {
      winner = "robot";
    }
    return new GameView(game.id(), game.number(), game.yours(), game.yourShots(), game.robotShots(), yoursLeft, robotsLeft, winner);
  }
}
`,
    'GameController.java': `@RestController
@RequestMapping("/api/games")
class GameController {
  private final Map<Integer, Game> games = new HashMap<>();
  private int nextId = 1;

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  GameView start(@RequestBody NewGame wanted) {
    int number = wanted.number();
    Game game = new Game(nextId++, number, Fleet.yours(number), Fleet.robots(number), new ArrayList<>(), new ArrayList<>());
    games.put(game.id(), game);
    return GameView.of(game);
  }

  @GetMapping("/{id}")
  GameView show(@PathVariable int id) {
    return GameView.of(find(id));
  }

  @PostMapping("/{id}/shots")
  Round shoot(@PathVariable int id, @RequestBody Aim aim) {
    Game game = find(id);
    if (!Sea.SQUARES.contains(aim.square())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
    if (GameView.of(game).winner() != null || Game.squares(game.yourShots()).contains(aim.square())) {
      throw new ResponseStatusException(HttpStatus.CONFLICT);
    }
    Shot yours = fire(aim.square(), game.robots(), game.yourShots());
    if (GameView.of(game).winner() != null) {
      return new Round(yours, null);
    }
    return new Round(yours, fire(Robot.aim(game.robotShots()), game.yours(), game.robotShots()));
  }

  @GetMapping("/{id}/shots")
  List<Shot> shots(@PathVariable int id, @RequestParam(required = false) String result) {
    return find(id).yourShots().stream()
        .filter(shot -> result == null || shot.result().equals(result))
        .toList();
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void giveUp(@PathVariable int id) {
    games.remove(find(id).id());
  }

  /** Works out what a shot does, and adds it to the others. */
  private Shot fire(String square, List<Ship> ships, List<Shot> shots) {
    List<String> squares = new ArrayList<>(Game.squares(shots));
    squares.add(square);
    Shot shot = new Shot(square, Rules.result(square, ships, squares));
    shots.add(shot);
    return shot;
  }

  private Game find(int id) {
    Game game = games.get(id);
    if (game == null) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
    return game;
  }
}
`,
    'Robot.java': `class Robot {

  static String aim(List<Shot> shots) {
    List<String> tried = Game.squares(shots);
    for (Shot shot : shots) {
      if (shot.result().equals("hit")) {
        for (String next : Sea.around(shot.square())) {
          if (!tried.contains(next)) {
            return next;
          }
        }
      }
    }
    List<String> free = Sea.SQUARES.stream().filter(square -> !tried.contains(square)).toList();
    return free.get(new Random().nextInt(free.size()));
  }
}
`,
  },
  checks: [
    ...step(1, ...works(
      result('A shot into the water is a miss, and one on a ship is a hit', [[], 'B2', 'miss'], [['B2'], 'A2', 'hit'], [['A1'], 'D5', 'hit']),
      result('A ship is sunk with the last of its squares', [['A1'], 'A2', 'sunk'], [['C5', 'E5'], 'D5', 'sunk']),
      asks('The ships that are left are counted', ['POST /look/left', { send: { ships: FLEET, shots: ['A1', 'C5', 'D5'], square: '' }, body: { left: 2 } }], ['POST /look/left', { send: { ships: FLEET, shots: ['A1', 'C5', 'A2'], square: '' }, body: { left: 1 } }]),
    )),
    ...step(2,
      ...works(
        asks('A new game is a 201, and shows your ships', ['POST /api/games', { send: { number: 7 }, status: 201, body: { id: 1, number: 7, yours: ships(YOURS), yourShots: [], robotShots: [], yoursLeft: 5, robotsLeft: 5, winner: null } }]),
        asks('You can look at it again, next to other games', START, ['POST /api/games', { send: { number: 12 }, status: 201, has: { id: 2 } }], ['GET /api/games/1', { has: { id: 1, number: 7 } }], ['GET /api/games/2', { has: { id: 2, number: 12 } }]),
      ),
      ...careful(
        asks('The answer never gives the robot’s ships away', START, ['GET /api/games/1', { that: ({ body }) => (body.robots || JSON.stringify(body).includes(JSON.stringify(CARRIER)) ? 'Look at the answer to GET /api/games/1: the robot’s ships are in it. Anyone can open the browser’s tools and read that.' : null) }]),
        status('A game that isn’t there is a 404', 'GET /api/games/99', 404),
      ),
    ),
    ...step(3, ...works(
      asks('Your shot comes back with its result', START, hits(WATER[0], 'miss'), hits(DESTROYER[0], 'hit'), hits(DESTROYER[1], 'sunk')),
      asks('The robot shoots back, and both shots are kept', START, shot(CARRIER[0], { keep: (kept, r) => { kept.robot = r.body.robots } }), ['GET /api/games/1', { that: ({ body }) => (body.yourShots.length === 1 && body.robotShots.length === 1 && ['miss', 'hit'].includes(body.robotShots[0].result) ? null : `After one round there should be one shot of yours and one of the robot, but there are ${body.yourShots?.length} and ${body.robotShots?.length}.`) }]),
      asks('Sinking the last ship wins, and nobody shoots back', START, ...[...DESTROYER, ...SUBMARINE, ...CRUISER, ...BATTLESHIP, ...CARRIER.slice(0, 4)].map(s => shot(s)), shot(CARRIER[4], { body: { yours: { square: CARRIER[4], result: 'sunk' }, robots: null } }), ['GET /api/games/1', { has: { robotsLeft: 0, winner: 'you' } }]),
    )),
    ...step(4,
      ...works(asks('A square that isn’t on the board is a 400', START, shot('K1', { status: 400 }), shot('A11', { status: 400 }), shot('', { status: 400 }))),
      ...careful(
        asks('The same square twice is a 409, and costs you nothing', START, shot(WATER[3]), shot(WATER[3], { status: 409 }), ['GET /api/games/1', { that: ({ body }) => (body.yourShots.length === 1 && body.robotShots.length === 1 ? null : 'A refused shot must not be kept, and the robot must not shoot back.') }]),
        asks('Shooting in a game that isn’t there is a 404', ['POST /api/games/5/shots', { send: { square: 'A1' }, status: 404 }]),
        asks('After the end, it’s a 409', START, ...[...DESTROYER, ...SUBMARINE, ...CRUISER, ...BATTLESHIP, ...CARRIER].map(s => shot(s)), shot(WATER[0], { status: 409 })),
      ),
    ),
    ...step(5, ...works(
      asks('Your shots are listed, all of them or only the hits', START, shot(WATER[0]), shot(CARRIER[0]), shot(WATER[5]), ['GET /api/games/1/shots', { has: [{ square: WATER[0] }, { square: CARRIER[0] }, { square: WATER[5] }] }], ['GET /api/games/1/shots?result=hit', { body: [{ square: CARRIER[0], result: 'hit' }] }]),
      asks('Giving up is a 204, and after that the game is gone', START, ['DELETE /api/games/1', { status: 204 }], ['GET /api/games/1', { status: 404 }]),
    ), ...careful(asks('An id is never used twice', START, ['DELETE /api/games/1', { status: 204 }], ['POST /api/games', { send: { number: 3 }, status: 201, has: { id: 2 } }]))),
    ...step(6,
      ...works(
        aims('After a hit, the robot shoots next to it', [['A1', 'miss'], ['E5', 'hit']], s => (['D5', 'F5', 'E4', 'E6'].includes(s) ? null : `It hit E5, so D5, E6, F5 or E4 would be a good idea. It chose ${s}.`)),
        aims('It knows what it has tried around there', [['E5', 'hit'], ['D5', 'miss'], ['E6', 'miss'], ['F5', 'miss']], s => (s === 'E4' ? null : `D5, E6 and F5 are used up, so it has to be E4. It chose ${s}.`)),
      ),
      ...careful(aims('It never shoots at the same square twice', SEA.filter(s => s !== 'J3').map(s => [s, 'miss']), s => (s === 'J3' ? null : `Only J3 is left, but it chose ${s}.`))),
    ),
    ...tidy(
      ['The address of the games is written once', (_, files) => ((files['GameController.java'] ?? '').match(/Mapping\("\/api\/games/g) ?? []).length === 1, 'Let `@RequestMapping("/api/games")` on the class do that part, and leave it out above the methods.'],
      ['The 404 is decided in one place', (_, files) => ((files['GameController.java'] ?? '').match(/NOT_FOUND|notFound\(\)/g) ?? []).length === 1, 'Every method looks for a game first. Write one `find(int id)` that does it, and use it everywhere.'],
      ['The controller leaves the rules to `Rules`', (_, files) => !/containsAll|squares\(\)\s*\.contains/.test(files['GameController.java'] ?? ''), 'The controller answers requests. Whether a ship is sunk is a question for `Rules`.'],
    ),
  ],
  hints: [
    'Begin with `Rules`: it’s plain Java, like in module 1, and everything else stands on it.',
    'For a shot, three things happen in this order: make a list of all squares so far plus the new one, ask `Rules.result`, and add a `new Shot(square, result)` to the game’s own list.',
    'You and the robot shoot in the same way, only at other ships. One private method, `fire(square, ships, shots)`, can do it for both.',
  ],
  takeaway: 'The server decides, and the browser only shows. That’s how every online game stops people from cheating, and how a bank stops them from writing their own balance.',
  ideas: [
    'When the game is over, show where the robot’s ships were. The answer may tell everything then.',
    'Two people against each other: give each player a secret word when the game starts, and ask for it with every shot.',
    'Keep a list of the best: `GET /api/games/best?number=7` with the fewest shots that anyone needed.',
  ],
  interview: [
    ['Why doesn’t the server simply send the whole `Game`?', 'Because the browser belongs to the player. Everything that’s sent can be read, whether the page shows it or not. So what goes out is a record of its own, with only what this person may know. That’s often called a DTO.'],
    ['When do you answer 400, 404 and 409?', '400 means the request makes no sense, like the square K1. 404 means that the thing in the address isn’t there. 409 means the request is fine, but doesn’t fit what’s going on: the square was used, or the game is over.'],
    ['Why is shooting a POST and not a GET?', 'It changes something. Browsers and networks feel free to repeat a GET, or to answer it from memory. If shooting were a GET, a preview of a link could fire.'],
    ['What happens to the games when the server restarts?', 'They’re gone, because they live in a map in memory. With two servers, a player would also find their game only on one of them. Both are solved by keeping the games in a database or in Redis.'],
    ['Two shots for the same game arrive at the same moment. What can go wrong?', 'Two threads run the same method on the same lists. Both may see the square as free, or a list may break while both add to it. You’d let one shot finish before the next begins, with a lock for each game or a version number in the database.'],
  ],
  home: [file('GameTest.java', `class GameTest {
  private final Ship tug = new Ship("Tug", List.of("A1", "A2"));
  private final Ship ferry = new Ship("Ferry", List.of("C5", "D5", "E5"));
  private final List<Ship> ships = List.of(tug, ferry);

  @Test
  void aShotMissesHitsOrSinks() {
    assertEquals("miss", Rules.result("B2", ships, List.of("B2")));
    assertEquals("hit", Rules.result("A1", ships, List.of("A1")));
    assertEquals("sunk", Rules.result("A2", ships, List.of("A1", "A2")));
  }

  @Test
  void sunkShipsAreNotCounted() {
    assertEquals(2, Rules.left(ships, List.of("A1")));
    assertEquals(1, Rules.left(ships, List.of("A1", "A2")));
  }

  @Test
  void theRobotFollowsAHit() {
    String next = Robot.aim(List.of(new Shot("E5", "hit")));
    assertTrue(Sea.around("E5").contains(next));
  }

  @Test
  void aWholeGameCanBeWon() {
    GameController games = new GameController();
    GameView game = games.start(new NewGame(7));
    Fleet.robots(7).stream().flatMap(ship -> ship.squares().stream()).forEach(square -> games.shoot(game.id(), new Aim(square)));
    assertEquals("you", games.show(game.id()).winner());
    assertThrows(ResponseStatusException.class, () -> games.shoot(game.id(), new Aim("A1")));
  }

  @Test
  void aGameThatWasGivenUpIsGone() {
    GameController games = new GameController();
    GameView game = games.start(new NewGame(7));
    games.giveUp(game.id());
    assertThrows(ResponseStatusException.class, () -> games.show(game.id()));
  }
}
`)],
}
