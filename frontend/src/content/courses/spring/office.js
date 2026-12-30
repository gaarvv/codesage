// The ticket office grew over the whole course, before the modules got projects of their own.
// This is what it looked like where the first module that still builds on it goes on.
export const OFFICE = {
  'Trip.java': `record Trip(int id, String from, String to, int zones, int seats) {}
`,
  'NewTrip.java': `record NewTrip(String from, String to, int zones, int seats) {}
`,
  'Quote.java': `record Quote(int zones, int people, int total) {}
`,
  'TripController.java': `@RestController
@RequestMapping("/trips")
class TripController {
  private final TripService trips;
  private final FareService fares;

  TripController(TripService trips, FareService fares) {
    this.trips = trips;
    this.fares = fares;
  }

  @GetMapping
  List<Trip> list(@RequestParam(required = false) String to) {
    return trips.list(to);
  }

  @GetMapping("/{id}")
  Trip one(@PathVariable int id) {
    return find(id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  Trip add(@RequestBody NewTrip sent) {
    return trips.add(sent);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void cancel(@PathVariable int id) {
    trips.cancel(find(id));
  }

  @GetMapping("/{id}/quote")
  Quote quote(@PathVariable int id, @RequestParam List<Integer> ages) {
    return fares.quote(find(id).zones(), ages);
  }

  private Trip find(int id) {
    return trips.find(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }
}
`,
  'TripService.java': `@Service
class TripService {
  private final Map<Integer, Trip> trips = new TreeMap<>(Map.of(
      1, new Trip(1, "Northam", "Calder", 2, 120),
      2, new Trip(2, "Calder", "Westry", 3, 80),
      3, new Trip(3, "Westry", "Calder", 3, 200)));
  private int nextId = 4;

  /** All trips, or only those to one city. */
  List<Trip> list(String to) {
    return trips.values().stream()
        .filter(trip -> to == null || trip.to().equalsIgnoreCase(to))
        .toList();
  }

  Optional<Trip> find(int id) {
    return Optional.ofNullable(trips.get(id));
  }

  Trip add(NewTrip sent) {
    Trip trip = new Trip(nextId++, sent.from(), sent.to(), sent.zones(), sent.seats());
    trips.put(trip.id(), trip);
    return trip;
  }

  void cancel(Trip trip) {
    trips.remove(trip.id());
  }
}
`,
  'FareService.java': `@Service
class FareService {
  private final int perZone;
  private final int booking;
  private final List<Discount> discounts;

  FareService(@Value("\${fares.per-zone:4}") int perZone, @Value("\${fares.booking:2}") int booking, List<Discount> discounts) {
    this.perZone = perZone;
    this.booking = booking;
    this.discounts = discounts;
  }

  Quote quote(int zones, List<Integer> ages) {
    if (ages.isEmpty()) {
      throw new IllegalArgumentException("Somebody has to travel.");
    }
    int total = ages.stream().mapToInt(age -> price(zones, age)).sum();
    int off = discounts.stream().mapToInt(d -> d.off(zones, ages.size(), total)).sum();
    return new Quote(zones, ages.size(), Math.max(0, total - off));
  }

  int price(int zones, int age) {
    if (age < 0) {
      throw new IllegalArgumentException("An age can't be below 0.");
    }
    int full = zones * perZone + booking;
    if (age < 6) {
      return 0;
    }
    if (age < 16) {
      return full / 2;
    }
    return full;
  }
}
`,
  'Discount.java': `interface Discount {
  /** How much to take off this total. */
  int off(int zones, int people, int total);
}
`,
  'GroupDiscount.java': `/** A tenth off for five people or more. */
@Component
class GroupDiscount implements Discount {

  @Override
  public int off(int zones, int people, int total) {
    return people >= 5 ? total / 10 : 0;
  }
}
`,
  'LongTripDiscount.java': `/** 5 off for trips of six zones or more. */
@Component
class LongTripDiscount implements Discount {

  @Override
  public int off(int zones, int people, int total) {
    return zones >= 6 ? 5 : 0;
  }
}
`,
  'application.properties': `fares.per-zone=4
fares.booking=2
`,
}
