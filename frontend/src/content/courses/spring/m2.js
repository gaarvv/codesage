// Module 2: a first API, kept in memory.
import { ask, asks, careful, gives, status, tidy, works } from '../../checks.js'
import { travel } from '../../film.js'

const lessons = {
  'spring-filter': {
    mode: 'write',
    story: 'Nobody wants to read the whole timetable. People going to Calder want to see the trips to Calder, and nothing else.',
    learn: [
      'Settings after the `?` in an address are the natural place for filters: `/trips?to=Calder`.',
      '`@RequestParam(required = false) String to` makes one optional. Left out, `to` is `null`.',
      'When there’s no filter, answer with everything. When nothing matches, answer with an empty list. That’s a good answer, not an error.',
      '`a.equalsIgnoreCase(b)` compares two texts without caring about capitals.',
    ],
    example: 'record Dish(String name, String kind) {}\n\n@RestController\nclass MenuController {\n  private final List<Dish> dishes = List.of(\n      new Dish("Tomato soup", "starter"), new Dish("Ravioli", "main"), new Dish("Curry", "main"));\n\n  @GetMapping("/dishes")\n  List<Dish> dishes(@RequestParam(required = false) String kind) {\n    if (kind == null) {\n      return dishes;\n    }\n    return dishes.stream()\n        .filter(dish -> dish.kind().equalsIgnoreCase(kind))\n        .toList();\n  }\n}',
    visual: travel(['browser', 'dishes()', 'the list'],
      [8, 0, '/dishes?kind=MAIN', 'Somebody asks for the main courses.'],
      [9, 1, 'kind = "MAIN"', 'Spring reads the part after the question mark into `kind`.'],
      [[10, 11], 1, 'kind = "MAIN"', 'There is a filter, so this block is skipped. Without one, `kind` is `null` and everything goes back.'],
      [[13, 14], 2, 'Ravioli, Curry', 'Each dish is compared, and capitals don’t matter.'],
      [15, 0, '[{…}, {…}]', 'Two dishes go back as JSON.', { tone: 'good' }],
    ),
    task: 'Answer `GET /trips` with all trips. With `?to=Calder`, answer with only the trips to that city, whatever the capitals.',
    starter: 'record Trip(int id, String from, String to) {}\n\n@RestController\nclass TripController {\n  private final List<Trip> trips = List.of(\n      new Trip(1, "Northam", "Calder"), new Trip(2, "Calder", "Westry"), new Trip(3, "Westry", "Calder"));\n\n}\n',
    solution: 'record Trip(int id, String from, String to) {}\n\n@RestController\nclass TripController {\n  private final List<Trip> trips = List.of(\n      new Trip(1, "Northam", "Calder"), new Trip(2, "Calder", "Westry"), new Trip(3, "Westry", "Calder"));\n\n  @GetMapping("/trips")\n  List<Trip> trips(@RequestParam(required = false) String to) {\n    if (to == null) {\n      return trips;\n    }\n    return trips.stream()\n        .filter(trip -> trip.to().equalsIgnoreCase(to))\n        .toList();\n  }\n}\n',
    tests: [
      asks('Without a filter you get all three', ['GET /trips', { that: r => (r.body?.length === 3 ? null : `GET /trips should give 3 trips, but gave ${r.body?.length ?? 'nothing'}`) }]),
      gives('Only trips to Calder', 'GET /trips?to=Calder', [{ id: 1, from: 'Northam', to: 'Calder' }, { id: 3, from: 'Westry', to: 'Calder' }]),
      gives('Capitals don’t matter', 'GET /trips?to=wESTRY', [{ id: 2, from: 'Calder', to: 'Westry' }]),
      gives('No match gives an empty list', 'GET /trips?to=Atlantis', []),
    ],
    hints: ['Copy the shape of the example: `@GetMapping("/trips")` above a method that returns `List<Trip>`.', 'The parameter is `@RequestParam(required = false) String to`. If it’s `null`, return the whole list.', 'Otherwise: `trips.stream().filter(trip -> trip.to().equalsIgnoreCase(to)).toList()`.'],
    takeaway: 'A list that’s empty is still a list. Answer 200 with `[]`, and keep 404 for “this one thing doesn’t exist”.',
  },

  'spring-post': {
    mode: 'write',
    story: 'A new trip is starting next week, and the manager wants to add it without calling you. Until now your server only talks. Time to let it listen.',
    learn: [
      '`GET` reads. `POST` creates something new. The data travels in the **body** of the request, as JSON.',
      '`@PostMapping` receives it, and `@RequestBody NewTrip trip` turns the JSON into your record, matching by name.',
      'Answer with status **201 Created** by adding `@ResponseStatus(HttpStatus.CREATED)`. Send back what you saved, with its new number.',
      'Never let the sender pick the number. So there are two records: one for what comes in, one for what you keep.',
    ],
    example: 'record NewNote(String text) {}\nrecord Note(int id, String text) {}\n\n@RestController\nclass NoteController {\n  private final List<Note> notes = new ArrayList<>();\n  private int nextId = 1;\n\n  @PostMapping("/notes")\n  @ResponseStatus(HttpStatus.CREATED)\n  Note add(@RequestBody NewNote sent) {\n    Note note = new Note(nextId++, sent.text());\n    notes.add(note);\n    return note;\n  }\n}',
    visual: travel(['browser', 'add()', 'notes'],
      [9, 0, 'POST { "text": "Buy oil" }', 'The browser sends JSON in the body of the request.'],
      [11, 1, 'NewNote[text=Buy oil]', '`@RequestBody` turns it into a `NewNote`. It has no number yet.'],
      [12, 1, 'Note[id=1, text=Buy oil]', '`nextId++` gives the number 1, and moves on to 2 for the next note.'],
      [13, 2, 'Note 1', 'The note is kept in the list.'],
      [[10, 14], 0, '201 { "id": 1, "text": "Buy oil" }', 'Back goes status 201, with the note and its number.', { tone: 'good' }],
    ),
    task: 'Handle `POST /trips` with `{ from, to, seats }`. Keep the trip in the list, number it from 1, and answer 201 with it. `GET /trips` is already there.',
    starter: 'record NewTrip(String from, String to, int seats) {}\nrecord Trip(int id, String from, String to, int seats) {}\n\n@RestController\nclass TripController {\n  private final List<Trip> trips = new ArrayList<>();\n  private int nextId = 1;\n\n  @GetMapping("/trips")\n  List<Trip> trips() {\n    return trips;\n  }\n\n}\n',
    solution: 'record NewTrip(String from, String to, int seats) {}\nrecord Trip(int id, String from, String to, int seats) {}\n\n@RestController\nclass TripController {\n  private final List<Trip> trips = new ArrayList<>();\n  private int nextId = 1;\n\n  @GetMapping("/trips")\n  List<Trip> trips() {\n    return trips;\n  }\n\n  @PostMapping("/trips")\n  @ResponseStatus(HttpStatus.CREATED)\n  Trip add(@RequestBody NewTrip sent) {\n    Trip trip = new Trip(nextId++, sent.from(), sent.to(), sent.seats());\n    trips.add(trip);\n    return trip;\n  }\n}\n',
    tests: [
      asks('A new trip comes back with number 1', ['POST /trips', { send: { from: 'Calder', to: 'Westry', seats: 80 }, status: 201, body: { id: 1, from: 'Calder', to: 'Westry', seats: 80 } }]),
      asks('The next one gets number 2', ['POST /trips', { send: { from: 'A', to: 'B', seats: 1 }, status: 201 }], ['POST /trips', { send: { from: 'C', to: 'D', seats: 2 }, status: 201, has: { id: 2 } }]),
      asks('It’s really kept', ['POST /trips', { send: { from: 'Calder', to: 'Westry', seats: 80 }, status: 201 }], ['GET /trips', { body: [{ id: 1, from: 'Calder', to: 'Westry', seats: 80 }] }]),
    ],
    hints: ['Put `@PostMapping("/trips")` and `@ResponseStatus(HttpStatus.CREATED)` above a method that returns `Trip`.', 'It takes `@RequestBody NewTrip sent`. Make the trip with `new Trip(nextId++, sent.from(), sent.to(), sent.seats())`.', 'Don’t forget `trips.add(trip);` before `return trip;`.'],
    takeaway: 'What comes in and what you store are different things. Two small records keep it that way.',
  },

  'spring-change': {
    mode: 'write',
    story: 'The morning trip gets a longer train, and the late one is cancelled. The timetable has to follow.',
    learn: [
      '`PUT /trips/2` replaces trip 2 with what you send. `DELETE /trips/2` removes it. The address says which one, the method says what to do.',
      'A `Map` with the id as its key is handy here: `trips.containsKey(id)`, `trips.put(id, trip)`, `trips.remove(id)`.',
      'After a delete there’s nothing left to send, so answer **204 No Content**: `ResponseEntity.noContent().build()`.',
      'If the trip isn’t there, say so with 404. `ResponseEntity.notFound().build()` does that.',
    ],
    example: 'record Locker(int id, String owner) {}\nrecord NewOwner(String owner) {}\n\n@RestController\n@RequestMapping("/lockers")\nclass LockerController {\n  private final Map<Integer, Locker> lockers = new TreeMap<>(Map.of(1, new Locker(1, "Ada"), 2, new Locker(2, "Bo")));\n\n  @PutMapping("/{id}")\n  ResponseEntity<Locker> change(@PathVariable int id, @RequestBody NewOwner sent) {\n    if (!lockers.containsKey(id)) {\n      return ResponseEntity.notFound().build();\n    }\n    Locker locker = new Locker(id, sent.owner());\n    lockers.put(id, locker);\n    return ResponseEntity.ok(locker);\n  }\n\n  @DeleteMapping("/{id}")\n  ResponseEntity<Void> empty(@PathVariable int id) {\n    if (lockers.remove(id) == null) {\n      return ResponseEntity.notFound().build();\n    }\n    return ResponseEntity.noContent().build();\n  }\n}',
    visual: travel(['browser', 'controller', 'lockers'],
      [[5, 9], 0, 'PUT /lockers/1 { "owner": "Cy" }', '`@RequestMapping` on the class is the start of every address in it. So this goes to `change`.'],
      [11, 2, 'locker 1?', 'Is there a locker 1? Yes, so go on.'],
      [[14, 15], 2, 'Locker[id=1, owner=Cy]', 'A record can’t change, so a new one takes its place in the map.'],
      [16, 0, '200 { "id": 1, "owner": "Cy" }', 'The new locker goes back.', { tone: 'good' }],
      [[19, 21], 2, 'DELETE /lockers/9', '`remove` gives back what it removed, or `null` if there was nothing. There is no locker 9.', { tone: 'bad' }],
      [22, 0, '404', 'So the answer is 404. For locker 2 it would have been 204, with no body.'],
    ),
    task: 'Handle `PUT /trips/{id}` with a `NewTrip`, and answer 200 with the changed trip. Handle `DELETE /trips/{id}` with 204. Both answer 404 for a trip that isn’t there.',
    starter: 'record NewTrip(String to, int seats) {}\nrecord Trip(int id, String to, int seats) {}\n\n@RestController\n@RequestMapping("/trips")\nclass TripController {\n  private final Map<Integer, Trip> trips = new TreeMap<>(Map.of(\n      1, new Trip(1, "Calder", 120), 2, new Trip(2, "Westry", 80)));\n\n  @GetMapping\n  List<Trip> all() {\n    return List.copyOf(trips.values());\n  }\n\n}\n',
    solution: 'record NewTrip(String to, int seats) {}\nrecord Trip(int id, String to, int seats) {}\n\n@RestController\n@RequestMapping("/trips")\nclass TripController {\n  private final Map<Integer, Trip> trips = new TreeMap<>(Map.of(\n      1, new Trip(1, "Calder", 120), 2, new Trip(2, "Westry", 80)));\n\n  @GetMapping\n  List<Trip> all() {\n    return List.copyOf(trips.values());\n  }\n\n  @PutMapping("/{id}")\n  ResponseEntity<Trip> change(@PathVariable int id, @RequestBody NewTrip sent) {\n    if (!trips.containsKey(id)) {\n      return ResponseEntity.notFound().build();\n    }\n    Trip trip = new Trip(id, sent.to(), sent.seats());\n    trips.put(id, trip);\n    return ResponseEntity.ok(trip);\n  }\n\n  @DeleteMapping("/{id}")\n  ResponseEntity<Void> cancel(@PathVariable int id) {\n    if (trips.remove(id) == null) {\n      return ResponseEntity.notFound().build();\n    }\n    return ResponseEntity.noContent().build();\n  }\n}\n',
    tests: [
      asks('PUT changes trip 1', ['PUT /trips/1', { send: { to: 'Calder', seats: 320 }, body: { id: 1, to: 'Calder', seats: 320 } }], ['GET /trips', { body: [{ id: 1, to: 'Calder', seats: 320 }, { id: 2, to: 'Westry', seats: 80 }] }]),
      asks('DELETE removes trip 2', ['DELETE /trips/2', { status: 204 }], ['GET /trips', { body: [{ id: 1, to: 'Calder', seats: 120 }] }]),
      asks('Deleting it again is a 404', ['DELETE /trips/2', { status: 204 }], ['DELETE /trips/2', { status: 404 }]),
      asks('Changing a trip that isn’t there is a 404, and adds nothing', ['PUT /trips/9', { send: { to: 'Atlantis', seats: 1 }, status: 404 }], ['GET /trips', { that: r => (r.body.length === 2 ? null : 'PUT /trips/9 shouldn’t add a trip') }]),
    ],
    hints: ['The class already starts every address with `/trips`, so you need `@PutMapping("/{id}")` and `@DeleteMapping("/{id}")`.', 'In `change`, check `if (!trips.containsKey(id))` first. Then `trips.put(id, new Trip(id, sent.to(), sent.seats()))`.', '`trips.remove(id)` returns `null` when there was nothing to remove. Then answer `ResponseEntity.notFound().build()`.'],
    takeaway: 'Same address, different methods: GET reads it, PUT replaces it, DELETE removes it. Anyone who knows that can guess your API.',
  },
}

const TRIPS = `@RestController
@RequestMapping("/trips")
class TripController {
  private final Map<Integer, Trip> trips = new TreeMap<>(Map.of(
      1, new Trip(1, "Northam", "Calder", 2, 120),
      2, new Trip(2, "Calder", "Westry", 3, 80),
      3, new Trip(3, "Westry", "Calder", 3, 200)));
  private int nextId = 4;
`

const build = {
  intro: 'Your fares work, but only for whoever can read Java. Now the ticket office gets a counter: an API that any app or website can talk to.',
  steps: [
    '`TripController.java` already holds three trips. Answer `GET /trips` with all of them, and `GET /trips?to=Calder` with the trips to that city, whatever the capitals.',
    'Answer `GET /trips/{id}` with one trip.',
    'Handle `POST /trips` with a `NewTrip`. Give it the next number, keep it, and answer 201 with the trip.',
    'Handle `DELETE /trips/{id}` with 204.',
    'Answer `GET /trips/{id}/quote?ages=40,10` with a quote. Your `Fares.quote` from the last build already does the sums: give it the trip’s `zones()` and the ages.',
    'A trip that isn’t there is always a 404.',
  ],
  adds: {
    'Trip.java': 'record Trip(int id, String from, String to, int zones, int seats) {}\n',
    'NewTrip.java': 'record NewTrip(String from, String to, int zones, int seats) {}\n',
    'TripController.java': `${TRIPS}\n}\n`,
  },
  solution: {
    'Quote.java': 'record Quote(int zones, int people, int total) {}\n',
    'Fares.java': `class Fares {

  static final int PER_ZONE = 4;
  static final int BOOKING = 2;
  static final int GROUP_SIZE = 5;

  static int price(int zones, int age) {
    if (zones < 1 || zones > 9) {
      throw new IllegalArgumentException("Zones must be 1 to 9.");
    }
    if (age < 0) {
      throw new IllegalArgumentException("An age can't be below 0.");
    }
    int full = zones * PER_ZONE + BOOKING;
    if (age < 6) {
      return 0;
    }
    if (age < 16) {
      return full / 2;
    }
    return full;
  }

  static Quote quote(int zones, List<Integer> ages) {
    if (ages.isEmpty()) {
      throw new IllegalArgumentException("Somebody has to travel.");
    }
    int total = 0;
    for (int age : ages) {
      total += price(zones, age);
    }
    if (ages.size() >= GROUP_SIZE) {
      total = total * 90 / 100;
    }
    return new Quote(zones, ages.size(), total);
  }
}
`,
    'Trip.java': 'record Trip(int id, String from, String to, int zones, int seats) {}\n',
    'NewTrip.java': 'record NewTrip(String from, String to, int zones, int seats) {}\n',
    'TripController.java': `${TRIPS}
  @GetMapping
  List<Trip> list(@RequestParam(required = false) String to) {
    return trips.values().stream()
        .filter(trip -> to == null || trip.to().equalsIgnoreCase(to))
        .toList();
  }

  @GetMapping("/{id}")
  Trip one(@PathVariable int id) {
    return find(id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  Trip add(@RequestBody NewTrip sent) {
    Trip trip = new Trip(nextId++, sent.from(), sent.to(), sent.zones(), sent.seats());
    trips.put(trip.id(), trip);
    return trip;
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void cancel(@PathVariable int id) {
    trips.remove(find(id).id());
  }

  @GetMapping("/{id}/quote")
  Quote quote(@PathVariable int id, @RequestParam List<Integer> ages) {
    return Fares.quote(find(id).zones(), ages);
  }

  private Trip find(int id) {
    Trip trip = trips.get(id);
    if (trip == null) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
    return trip;
  }
}
`,
  },
  checks: [
    ...works(
      asks('GET /trips lists all three', ['GET /trips', { that: r => (Array.isArray(r.body) && r.body.length === 3 ? null : 'GET /trips should give a list of 3 trips') }]),
      gives('GET /trips/2 gives one trip', 'GET /trips/2', { id: 2, from: 'Calder', to: 'Westry', zones: 3, seats: 80 }),
      asks('?to=Calder gives the trips to Calder', ['GET /trips?to=Calder', { has: [{ id: 1 }, { id: 3 }] }]),
      asks('A new trip gets number 4 and is kept', ['POST /trips', { send: { from: 'Calder', to: 'Lakeside', zones: 1, seats: 60 }, status: 201, body: { id: 4, from: 'Calder', to: 'Lakeside', zones: 1, seats: 60 } }], ['GET /trips/4', { has: { to: 'Lakeside' } }]),
      asks('A cancelled trip is gone', ['DELETE /trips/1', { status: 204 }], ['GET /trips', { has: [{ id: 2 }, { id: 3 }] }]),
      gives('A quote uses your fares', 'GET /trips/1/quote?ages=40,10', { zones: 2, people: 2, total: 15 }),
    ),
    ...careful(
      status('GET /trips/99 is a 404', 'GET /trips/99', 404),
      status('Cancelling trip 99 is a 404', 'DELETE /trips/99', 404),
      status('A quote for trip 99 is a 404', 'GET /trips/99/quote?ages=30', 404),
      gives('Capitals in the city don’t matter', 'GET /trips?to=WESTRY', [{ id: 2, from: 'Calder', to: 'Westry', zones: 3, seats: 80 }]),
      gives('A city without trips gives an empty list', 'GET /trips?to=Atlantis', []),
      asks('Numbers are never used twice', ['DELETE /trips/3', { status: 204 }], ['POST /trips', { send: { from: 'A', to: 'B', zones: 1, seats: 1 }, status: 201, has: { id: 4 } }]),
    ),
    ...tidy(
      ['The start of the address is written once', code => (code.match(/Mapping\("\/trips/g) ?? []).length === 1, 'Let `@RequestMapping("/trips")` on the class do that part, and leave it out above the methods.'],
      ['The fares are worked out in one place', (code, files) => !/\* ?4|PER_ZONE/.test(files['TripController.java'] ?? ''), 'The controller shouldn’t know prices. Call `Fares.quote`.'],
    ),
  ],
  hints: ['Looking up a trip and answering 404 happens three times. Write a small method for it: `private Trip find(int id)`, which does `throw new ResponseStatusException(HttpStatus.NOT_FOUND);` when `trips.get(id)` is `null`.', 'For the filter, one line can do both cases: `.filter(trip -> to == null || trip.to().equalsIgnoreCase(to))`.', 'The quote: `return Fares.quote(find(id).zones(), ages);`, with `@RequestParam List<Integer> ages`. Spring splits the commas for you.'],
  takeaway: 'You’ve written an API that a real app could use. It forgets everything when it restarts, and it still believes anything people send. Both come next.',
}

const NOTE_LIST = 'record Song(int id, String title, int seconds) {}\n\n@RestController\nclass SongController {\n  private final List<Song> songs = List.of(\n      new Song(1, "Night train", 201), new Song(2, "Rain", 164), new Song(3, "Long way home", 354));\n\n}\n'
const test = {
  questions: [
    ask('What does `@RestController` tell Spring?', ['This class answers requests, and what its methods return is the answer', 'This class talks to the database', 'This class may only be used once', 'This class starts the server'], 'It’s a bean that answers web requests, and return values are sent back as text or JSON.'),
    ask('Which address does this method answer?', ['`GET /trips/7`', '`GET /trips?id=7`', '`POST /trips/7`', '`GET /trips`'], '`{id}` stands for a part of the path itself, not for something after the question mark.', '@GetMapping("/trips/{id}")\nTrip one(@PathVariable int id) { … }'),
    ask('Somebody sends `GET /trips/abc` to that method. What happens?', ['Spring answers 400, as `abc` isn’t a number', 'Your method runs with `id` set to 0', 'Spring answers 404', 'The server stops'], 'Spring can’t turn `abc` into an `int`, so it refuses the request before your method runs.', '@GetMapping("/trips/{id}")\nTrip one(@PathVariable int id) { … }'),
    ask('A new trip was created. Which status fits best?', ['201', '200', '204', '404'], '201 means Created. 200 only says that all is well.'),
    ask('Which status fits a successful delete with nothing to send back?', ['204', '404', '201', '500'], '204 means No Content: it worked, and there’s no body.'),
    ask('A search finds no trips to Atlantis. What should `GET /trips?to=Atlantis` answer?', ['200 with an empty list', '404', '400', '204 with an error message'], 'The question was fine, and the answer is “none”. 404 is for one thing that should be there and isn’t.'),
    ask('What does `@RequestBody` do?', ['It turns the JSON that was sent into an object', 'It reads a value from the address', 'It turns your answer into JSON', 'It checks that no field is empty'], 'It reads the body of the request. Checking the values is a separate step, which you’ll meet later.'),
    ask('What is `limit` when somebody calls `GET /trips`?', ['20', '`null`', '0', 'Nothing, it’s a 400'], '`defaultValue` is used when the parameter is missing.', '@GetMapping("/trips")\nList<Trip> list(@RequestParam(defaultValue = "20") int limit) { … }'),
    ask('Why shouldn’t the sender choose the id of a new trip?', ['Two people could pick the same one, or overwrite somebody else’s trip', 'JSON can’t hold numbers', 'Ids must be text', 'Spring would refuse it'], 'The server is the only one that knows which numbers are taken.'),
    ask('What does the JSON for this record look like?', ['`{ "name": "Wren", "seats": 90 }`', '`{ "Train": { "name": "Wren", "seats": 90 } }`', '`["Wren", 90]`', '`Train[name=Wren, seats=90]`'], 'Each part of the record becomes a field with the same name.', 'record Train(String name, int seats) {}\n\nnew Train("Wren", 90)'),
    ask('Which method and address fit “replace trip 4 with this one”?', ['`PUT /trips/4`', '`GET /trips/4/replace`', '`POST /replaceTrip?id=4`', '`DELETE /trips/4`'], 'The address names the thing, and the method says what to do with it.'),
  ],
  tasks: [
    { name: 'One song', task: 'Answer `GET /songs/{id}` with one song, or with 404 if there’s no such song.', starter: NOTE_LIST, solution: NOTE_LIST.replace('\n}\n', '  @GetMapping("/songs/{id}")\n  ResponseEntity<Song> one(@PathVariable int id) {\n    for (Song song : songs) {\n      if (song.id() == id) {\n        return ResponseEntity.ok(song);\n      }\n    }\n    return ResponseEntity.notFound().build();\n  }\n}\n'), tests: [gives('Song 2', 'GET /songs/2', { id: 2, title: 'Rain', seconds: 164 }), gives('Song 1', 'GET /songs/1', { id: 1, title: 'Night train', seconds: 201 }), status('Song 9 is a 404', 'GET /songs/9', 404)] },
    { name: 'Short songs', task: 'Answer `GET /songs` with all songs. With `?maxSeconds=210`, answer only with songs that are at most that long.', starter: NOTE_LIST, solution: NOTE_LIST.replace('\n}\n', '  @GetMapping("/songs")\n  List<Song> list(@RequestParam(required = false) Integer maxSeconds) {\n    return songs.stream().filter(s -> maxSeconds == null || s.seconds() <= maxSeconds).toList();\n  }\n}\n'), tests: [asks('Without a limit you get all three', ['GET /songs', { has: [{ id: 1 }, { id: 2 }, { id: 3 }] }]), asks('At most 210 seconds', ['GET /songs?maxSeconds=210', { has: [{ id: 1 }, { id: 2 }] }]), asks('Exactly 164 seconds still counts', ['GET /songs?maxSeconds=164', { has: [{ id: 2 }] }]), gives('Nothing that short', 'GET /songs?maxSeconds=10', [])] },
    { name: 'Lost property', task: 'Handle `POST /items` with `{ description }`. Number the items from 1, keep them, and answer 201 with `{ id, description }`. `GET /items` lists them.', starter: 'record NewItem(String description) {}\nrecord Item(int id, String description) {}\n\n@RestController\nclass LostProperty {\n\n}\n', solution: 'record NewItem(String description) {}\nrecord Item(int id, String description) {}\n\n@RestController\nclass LostProperty {\n  private final List<Item> items = new ArrayList<>();\n  private int nextId = 1;\n\n  @GetMapping("/items")\n  List<Item> list() {\n    return items;\n  }\n\n  @PostMapping("/items")\n  @ResponseStatus(HttpStatus.CREATED)\n  Item add(@RequestBody NewItem sent) {\n    Item item = new Item(nextId++, sent.description());\n    items.add(item);\n    return item;\n  }\n}\n', tests: [asks('A new item gets number 1', ['POST /items', { send: { description: 'Red scarf' }, status: 201, body: { id: 1, description: 'Red scarf' } }]), gives('The list starts empty', 'GET /items', []), asks('Items are kept in order', ['POST /items', { send: { description: 'Red scarf' }, status: 201 }], ['POST /items', { send: { description: 'One boot' }, status: 201, has: { id: 2 } }], ['GET /items', { body: [{ id: 1, description: 'Red scarf' }, { id: 2, description: 'One boot' }] }])] },
    { name: 'A counter', task: 'Handle `POST /visits`, which adds 1 to a count and answers with the new count. `GET /visits` answers with the count, and `DELETE /visits` sets it back to 0 and answers 204.', starter: '@RestController\nclass VisitController {\n  private int count = 0;\n\n}\n', solution: '@RestController\n@RequestMapping("/visits")\nclass VisitController {\n  private int count = 0;\n\n  @GetMapping\n  int count() {\n    return count;\n  }\n\n  @PostMapping\n  int add() {\n    count++;\n    return count;\n  }\n\n  @DeleteMapping\n  @ResponseStatus(HttpStatus.NO_CONTENT)\n  void reset() {\n    count = 0;\n  }\n}\n', tests: [gives('It starts at 0', 'GET /visits', 0), asks('Every POST adds one', ['POST /visits', { body: 1 }], ['POST /visits', { body: 2 }], ['GET /visits', { body: 2 }]), asks('DELETE starts again', ['POST /visits', { body: 1 }], ['DELETE /visits', { status: 204 }], ['GET /visits', { body: 0 }])] },
  ],
}

export default { lessons, build, test }
