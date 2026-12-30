// Module 2: a first API, kept in memory.
import { ask, asks, gives, status } from '../../checks.js'
import { travel } from '../../film.js'
import build from './ships/build.js'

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
    used: 'Sizes, colours and prices in a web shop are filters like this one, only with more of them. The whole search page is one address with a long tail.',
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
    used: 'Every post, every order and every message you ever sent began as a POST with a bit of JSON, and got its number from the server.',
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
    used: 'This set of methods is called REST. An API that follows it needs hardly any manual, which is why Stripe and GitHub are so pleasant to use.',
    takeaway: 'Same address, different methods: GET reads it, PUT replaces it, DELETE removes it. Anyone who knows that can guess your API.',
  },

  'spring-fault-400': {
    mode: 'incident',
    story: 'The city’s bike app has a new version, and people are complaining: “I can’t see my bike.” The log has four warnings from the last minute. Three of them are somebody else’s mistake. One is ours.',
    log: `2026-03-10T17:31:02.114Z  WARN 1 --- [nio-8080-exec-2] .w.s.m.s.DefaultHandlerExceptionResolver : Resolved [org.springframework.web.method.annotation.MethodArgumentTypeMismatchException: Method parameter 'number': Failed to convert value of type 'java.lang.String' to required type 'int'; For input string: "abc"]
2026-03-10T17:31:09.480Z  WARN 1 --- [nio-8080-exec-5] .w.s.m.s.DefaultHandlerExceptionResolver : Resolved [org.springframework.web.bind.MissingServletRequestParameterException: Required request parameter 'station' for method parameter type String is not present]
2026-03-10T17:31:15.902Z  WARN 1 --- [nio-8080-exec-3] .w.s.m.s.DefaultHandlerExceptionResolver : Resolved [org.springframework.web.bind.MissingPathVariableException: Required URI template variable 'id' for method parameter type int is not present]
2026-03-10T17:31:21.377Z  WARN 1 --- [nio-8080-exec-7] .w.s.m.s.DefaultHandlerExceptionResolver : Resolved [org.springframework.web.HttpRequestMethodNotSupportedException: Request method 'POST' is not supported]`,
    find: {
      ask: 'Each line is a request that Spring refused, with the reason in it. Which one can only be a mistake in our own code? Click it.',
      line: 3,
      leads: 24,
      right: 'Yes. Whoever sent this did everything right. It’s our own method that asks for a part of the address called `id`, and there’s no such part. Compare the address in `@GetMapping` with the parameter below it.',
      wrong: {
        1: 'Somebody asked for `/bikes/abc`. That isn’t a number, and Spring said so with a 400. That’s just what should happen.',
        2: 'Somebody asked for `/bikes` and left out `?station=`. They got a 400. Not nice, but not our mistake.',
        4: 'Somebody sent a POST to an address that only knows GET, and got a 405. Our code is fine.',
      },
      otherwise: 'Each line holds the name of an exception, and then what was wrong.',
    },
    learn: [
      'The first digit says **whose turn** it is. **4xx**: the request was wrong, so whoever sent it has to change something. **5xx**: the server is broken, so that’s you.',
      'The word `Resolved` means that Spring caught the problem and sent an answer. These lines are only warnings, and a busy server has thousands.',
      '`MissingServletRequestParameter` is about a caller who left something out: 400. `MissingPathVariable` is about you: the name in the braces and the name of the parameter don’t match. That’s a 500.',
      'Spring matches by **name**. `{number}` in the address needs `@PathVariable int number`, or `@PathVariable("number") int id`.',
    ],
    errors: [
      { name: '400 Bad Request', says: 'HttpMessageNotReadableException: JSON parse error', means: 'The body isn’t JSON, or a text stands where your record wants a number.', fix: 'Look at what was really sent. If a field may be missing or empty, use `Integer` instead of `int` in the record.' },
      { name: '404 Not Found', says: 'NoResourceFoundException: No static resource bikes/7', means: 'No method of yours answers that address. Spring even looked for a file with that name.', fix: 'Compare the address letter by letter, with the start from `@RequestMapping`. Does the class have `@RestController`?' },
      { name: '405 Method Not Allowed', says: 'Request method \'POST\' is not supported', means: 'The address is right, but there’s only a method for GET.', fix: 'Send the right method, or add a `@PostMapping`.' },
      { name: '415 Unsupported Media Type', says: 'Content-Type \'text/plain\' is not supported', means: 'The caller didn’t say that the body is JSON.', fix: 'Send the header `Content-Type: application/json`.' },
      { name: 'The app doesn’t start', says: 'Ambiguous mapping. Cannot map \'bikes\' method', means: 'Two methods answer the same address with the same method.', fix: 'The message names both. Change the address of one of them.' },
    ],
    task: 'Repair `BikeController`, so that `GET /bikes/7/battery` works again. The other refusals are right, so they have to stay.',
    file: 'BikeController.java',
    starter: 'record Bike(int number, String station, int battery) {}\n\n@RestController\nclass BikeController {\n  private final List<Bike> bikes = List.of(\n      new Bike(7, "Harbour", 80), new Bike(8, "Harbour", 15), new Bike(9, "Museum", 55));\n\n  @GetMapping("/bikes")\n  List<Bike> at(@RequestParam String station) {\n    return bikes.stream().filter(bike -> bike.station().equals(station)).toList();\n  }\n\n  @GetMapping("/bikes/{number}")\n  ResponseEntity<Bike> one(@PathVariable int number) {\n    for (Bike bike : bikes) {\n      if (bike.number() == number) {\n        return ResponseEntity.ok(bike);\n      }\n    }\n    return ResponseEntity.notFound().build();\n  }\n\n  @GetMapping("/bikes/{number}/battery")\n  ResponseEntity<Integer> battery(@PathVariable int id) {\n    for (Bike bike : bikes) {\n      if (bike.number() == id) {\n        return ResponseEntity.ok(bike.battery());\n      }\n    }\n    return ResponseEntity.notFound().build();\n  }\n}\n',
    solution: 'record Bike(int number, String station, int battery) {}\n\n@RestController\nclass BikeController {\n  private final List<Bike> bikes = List.of(\n      new Bike(7, "Harbour", 80), new Bike(8, "Harbour", 15), new Bike(9, "Museum", 55));\n\n  @GetMapping("/bikes")\n  List<Bike> at(@RequestParam String station) {\n    return bikes.stream().filter(bike -> bike.station().equals(station)).toList();\n  }\n\n  @GetMapping("/bikes/{number}")\n  ResponseEntity<Bike> one(@PathVariable int number) {\n    for (Bike bike : bikes) {\n      if (bike.number() == number) {\n        return ResponseEntity.ok(bike);\n      }\n    }\n    return ResponseEntity.notFound().build();\n  }\n\n  @GetMapping("/bikes/{number}/battery")\n  ResponseEntity<Integer> battery(@PathVariable int number) {\n    for (Bike bike : bikes) {\n      if (bike.number() == number) {\n        return ResponseEntity.ok(bike.battery());\n      }\n    }\n    return ResponseEntity.notFound().build();\n  }\n}\n',
    alarm: [['GET /bikes/abc'], ['GET /bikes'], ['GET /bikes/7/battery'], ['POST /bikes/7']],
    home: 'bikes',
    tests: [gives('The battery of bike 7 can be seen again', 'GET /bikes/7/battery', 80), gives('So can the one of bike 9', 'GET /bikes/9/battery', 55), status('A bike that isn’t there is still a 404', 'GET /bikes/99/battery', 404), status('“abc” is still a 400', 'GET /bikes/abc', 400), status('A list without a station is still a 400', 'GET /bikes', 400), status('And a POST is still a 405', 'POST /bikes/7', 405)],
    hints: ['The log says that something wants a part of the address called `id`. Search for `id` in the code.', 'The address is `/bikes/{number}/battery`, but the parameter below it is called `id`.', 'Rename the parameter to `number`, and use it in the comparison as well: `bike.number() == number`.'],
    takeaway: '4xx is their mistake, 5xx is yours. So look for the 5xx first, and don’t “repair” an answer that was right.',
    after: {
      first: 'How many are affected, and since when? Count the 500s of the last hour. If they began with the new version, go back to the old one, and look for the reason in peace.',
      never: 'Write one test for each address that expects a 200. It would have failed on your own computer, long before anybody wanted to ride home. And let an alarm ring for 5xx, but not for 4xx.',
    },
  },
}

const NOTE_LIST = 'record Song(int id, String title, int seconds) {}\n\n@RestController\nclass SongController {\n  private final List<Song> songs = List.of(\n      new Song(1, "Night train", 201), new Song(2, "Rain", 164), new Song(3, "Long way home", 354));\n\n}\n'
const test = {
  questions: [
    ask('Your log shows a lot of 404s and a few 500s. Where do you look first?', ['At the 500s, because those are the server’s own mistakes', 'At the 404s, because there are more of them', 'At neither, both are normal', 'At the 200s, to compare'], 'A 404 is often just a wrong link. A 500 means that a request was fine and your code broke.'),
    ask('What happens when somebody calls `GET /bikes/7`?', ['A 500, because no part of the path is called `id`', 'It works, as there’s only one part', 'A 404', 'A 400'], 'Spring matches by name. `{number}` and `id` don’t fit, and that’s a mistake in the code, so it’s a 500.', '@GetMapping("/bikes/{number}")\nBike one(@PathVariable int id) { … }'),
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
