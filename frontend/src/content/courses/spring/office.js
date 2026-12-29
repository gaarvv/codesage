// The ticket office grew over the whole course, before the modules got projects of their own.
// This is what it looked like where the first module that still builds on it goes on.
const TRIPS = `@RestController
@RequestMapping("/trips")
class TripController {
  private final Map<Integer, Trip> trips = new TreeMap<>(Map.of(
      1, new Trip(1, "Northam", "Calder", 2, 120),
      2, new Trip(2, "Calder", "Westry", 3, 80),
      3, new Trip(3, "Westry", "Calder", 3, 200)));
  private int nextId = 4;
`

export const OFFICE = {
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
}
