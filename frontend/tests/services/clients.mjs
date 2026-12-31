// Programs that ask others, in every way that Spring has for it. The same requests go to the real one and to ours,
// and everything that comes back, or that the others hear, must be the same.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { grade } from '../../src/engine/springEngine.js'

/** Of all headers, only these are compared. A real client sends a few more, about itself. */
const COUNT = ['content-type', 'accept', 'authorization', 'x-request-id', 'x-seen', 'x-key', 'x-api-version', 'idempotency-key', 'x-forwarded-for', 'x-forwarded-proto', 'x-forwarded-host', 'location', 'retry-after', 'etag', 'allow', 'deprecation', 'sunset', 'link', 'vary']
const only = headers => Object.fromEntries(Object.entries(headers ?? {}).map(([k, v]) => [k.toLowerCase(), k.toLowerCase() === 'allow' ? v.split(/, ?/).sort().join(', ') : v]).filter(([k]) => COUNT.includes(k)).sort())
const seen = ({ status, body, headers, fail }) => ({ status, body, headers: only(headers), ...(fail && { fail }) })

export const TOLD = `
@RestControllerAdvice
class Told {
  @ExceptionHandler(Exception.class) @ResponseStatus(HttpStatus.I_AM_A_TEAPOT)
  List<String> told(Exception e) { List<String> all = new ArrayList<>(); for (Throwable t = e; t != null && all.size() < 2; t = t.getCause()) all.add(t.getClass().getSimpleName() + ": " + String.valueOf(t.getMessage()).replaceAll("(?s)(JSON parse error).*", "$1").replaceAll("localhost:\\\\d+|weather:\\\\d+", "weather")); return all; }
}`
/** Whoever asks here hears what they sent. */
const echo = ({ query, headers, body, params }) => ({ query, headers: only(headers), body: body ?? null, ...params })
export const program = (name, code, requests, { peers = {}, settings = '', advice = true, more, dark } = {}) => ({
  name, services: ['front'], peers: Object.keys(peers).length ? Object.keys(peers) : ['weather'], file: 'front/App.java', routes: peers, requests, more, dark,
  given: [{ name: 'front/App.java', code: advice ? `${TOLD}\n${code}` : code }, ...(settings ? [{ name: 'front/application.properties', code: settings }] : [])],
})

const WEATHER = {
  'GET /at/:place': ({ params }) => ({ place: params.place, degrees: 12, sky: 'fog', by: 'station 4' }), 'GET /list': [{ place: 'Rye', degrees: 1 }, { place: 'Calder', degrees: 2 }], 'GET /echo': echo, 'POST /echo': echo, 'PUT /echo/:id': echo, 'PATCH /echo': echo, 'DELETE /echo/:id': { status: 204 },
  'GET /none': { status: 404, body: { title: 'Not here' } }, 'GET /broken': { status: 503, body: 'Come back later', headers: { 'retry-after': '7' } }, 'POST /bad': { status: 422, body: { detail: 'No such place' } }, 'GET /text': 'just text', 'GET /empty': { status: 200 }, 'POST /made': { status: 201, body: { id: 7 }, headers: { location: '/made/7' } },
}

const get = (...paths) => paths.map(p => ['GET', p])
/** The same questions with several versions, wherever the version is written. */
const versioned = use => {
  const [where, name] = use.split('=')
  return ['1', '1.0', '1.1', '1.2', '1.9', '2', '2.0.0', '2.1', '3', 'v2', 'x', '', null].flatMap(v => ['/trips', '/any', '/late', '/old'].map(p => (
    v === null ? ['GET', p] : where === 'header' ? ['GET', p, { headers: { [name]: v } }] : where === 'query-parameter' ? ['GET', `${p}?${name}=${v}`] : where === 'path-segment' ? ['GET', `/${v}${p}`] : ['GET', p, { headers: { accept: `application/json;${name}=${v}` } }]))).concat(where === 'header' ? [['POST', '/trips', { headers: { [name]: '2' }, body: { place: 'Rye', cents: 1 } }], ['POST', '/trips', { headers: { [name]: '1' }, body: {} }]] : [])
}
const MOVED = { 'GET /old': { status: 302, headers: { location: '/new?a=1' } }, 'POST /old': { status: 302, headers: { location: '/new' } }, 'PUT /old': { status: 301, headers: { location: '/new' } }, 'DELETE /old': { status: 303, headers: { location: '/new' } }, 'POST /keep': { status: 307, headers: { location: '/new' } }, 'PUT /keep': { status: 308, headers: { location: '/new' } }, 'GET /round': { status: 302, headers: { location: '/round' } }, 'GET /lost': { status: 302 }, 'GET /same': { status: 304, headers: { location: '/new' } }, 'GET /new': echo, 'POST /new': echo, 'PUT /new': echo }
const RECORDS = 'record Weather(String place, int degrees, String sky) { } record Place(String name) { } record Made(Long id) { }'
export const PROGRAMS = [
  program('a builder that Spring hands out', `${RECORDS}
@Component class First { final RestClient http; First(RestClient.Builder b, @Value("\${WEATHER_URL}") String url) { http = b.baseUrl(url).defaultHeader("X-Key", "first").build(); } }
@Component class Second { final RestClient http; Second(RestClient.Builder b, @Value("\${WEATHER_URL}") String url) { http = b.baseUrl(url).build(); } }
@RestController class Front { private final First first; private final Second second; private final RestClient.Builder own; private final String home; Front(First first, Second second, RestClient.Builder own, @Value("\${WEATHER_URL}") String url) { home = url; this.first = first; this.second = second; this.own = own.baseUrl(url); }
  @GetMapping("/first") Map<String, Object> first() { return first.http.get().uri("/echo?a={a}", "b c").retrieve().body(new ParameterizedTypeReference<Map<String, Object>>() { }); }
  @GetMapping("/second") Map<String, Object> second() { return second.http.get().uri("/echo").header("X-Seen", "1").retrieve().body(new ParameterizedTypeReference<Map<String, Object>>() { }); }
  @GetMapping("/clone") List<Object> clone2() { RestClient one = own.clone().defaultHeader("X-Key", "clone").build(); RestClient two = own.build(); RestClient three = one.mutate().defaultHeader("X-Seen", "3").build(); List<Object> all = new ArrayList<>(); for (RestClient c : List.of(one, two, three)) all.add(c.get().uri("/echo").retrieve().body(new ParameterizedTypeReference<Map<String, Object>>() { }).get("headers")); return all; }
  @GetMapping("/at/{place}") Weather at(@PathVariable String place) { return second.http.get().uri("/at/{place}", place).retrieve().body(Weather.class); }
  @GetMapping("/list") List<Weather> list() { return second.http.get().uri("/list").retrieve().body(new ParameterizedTypeReference<List<Weather>>() { }); }
  @GetMapping("/array") int array() { return second.http.get().uri("/list").retrieve().body(Weather[].class).length; }
  @GetMapping("/text") String text() { return second.http.get().uri("/text").retrieve().body(String.class); }
  @GetMapping("/entity") String entity() { ResponseEntity<Made> e = second.http.post().uri("/made").body(new Place("Rye")).retrieve().toEntity(Made.class); return e.getStatusCode() + " " + e.getBody().id() + " " + e.getHeaders().getFirst("Location") + " " + e.getHeaders().getLocation(); }
  @GetMapping("/gone/{id}") int gone(@PathVariable long id) { return second.http.delete().uri("/echo/{id}", id).retrieve().toBodilessEntity().getStatusCode().value(); }
  @PostMapping("/pass") Map<String, Object> pass(@RequestBody Place place) { return second.http.post().uri(u -> u.path("/echo").queryParam("q", place.name()).queryParam("n", 2).build()).contentType(MediaType.APPLICATION_JSON).body(place).retrieve().body(new ParameterizedTypeReference<Map<String, Object>>() { }); }
  @GetMapping("/built") Object built() { List<Object> all = new ArrayList<>(); for (Function<UriBuilder, URI> f : List.<Function<UriBuilder, URI>>of(u -> u.path("/echo").queryParam("q", "a+b=c&d/e?f%20é").build(), u -> u.path("/echo").queryParam("q", "{x}").build("a+b=c&d/e?f%20é"), u -> u.path("/at").pathSegment("a b", "c").queryParamIfPresent("n", Optional.empty()).build(), u -> u.path("/echo").queryParam("q", 1, 2).queryParam("flag").queryParamIfPresent("p", Optional.of("x")).build())) { try { second.http.get().uri(f).retrieve().toBodilessEntity(); } catch (HttpClientErrorException e) { all.add(e.getStatusCode().value()); } } return all; }
  @GetMapping("/typed") Object typed() { List<Object> all = new ArrayList<>(); for (String s : List.of("/echo?q=a+b", "/echo?q=a b&r=é", "/at/a%20b", "/at/x;y=1", "/echo?q=a%26b")) { try { second.http.get().uri(s).retrieve().toBodilessEntity(); } catch (HttpClientErrorException e) { all.add(e.getStatusCode().value()); } } second.http.get().uri(URI.create(home + "/at/a%20b?q=a%26b+c")).retrieve().toBodilessEntity(); second.http.get().uri("/echo?a={a}&b={b}", Map.of("a", "1&2", "b", "x y")).retrieve().toBodilessEntity(); return all; }
  @GetMapping("/fails/{path}") Object fails(@PathVariable String path) { return second.http.get().uri("/" + path).retrieve().body(Weather.class); }
  @GetMapping("/bad") Object bad() { try { return second.http.post().uri("/bad").body(Map.of("name", "x")).retrieve().body(Weather.class); } catch (HttpClientErrorException e) { return e.getStatusCode().value() + " " + e.getResponseBodyAsString() + " " + e.getResponseHeaders().getContentType() + " " + e.getStatusText(); } }
  @GetMapping("/broken") Object broken() { try { return second.http.get().uri("/broken").retrieve().body(String.class); } catch (HttpServerErrorException.ServiceUnavailable e) { return e.getResponseHeaders().getFirst("Retry-After"); } }
  @GetMapping("/own") Object own() { return second.http.get().uri("/none").retrieve().onStatus(HttpStatusCode::is4xxClientError, (q, a) -> { throw new IllegalStateException(q.getMethod() + " " + q.getURI().getPath() + " " + a.getStatusCode()); }).body(Weather.class); }
  @GetMapping("/quiet") Object quiet() { ResponseEntity<String> e = second.http.get().uri("/none").retrieve().onStatus(s -> s.value() == 404, (q, a) -> { }).toEntity(String.class); return e.getStatusCode().value() + " " + e.getBody(); }
  @GetMapping("/exchange/{path}") Object exchange(@PathVariable String path) { return second.http.get().uri("/{path}", path).exchange((q, a) -> a.getStatusCode().is2xxSuccessful() ? a.bodyTo(String.class) : "no: " + a.getStatusCode().value()); }
}`, [...get('/first', '/second', '/clone', '/at/Rye', '/at/a%20b', '/list', '/array', '/text', '/entity', '/gone/7'), ['POST', '/pass', { body: { name: 'Rye & Son' } }], ...get('/built', '/typed'), ...get('/fails/none', '/fails/broken', '/fails/text', '/fails/empty', '/fails/list', '/fails/nowhere', '/bad', '/broken', '/own', '/quiet', '/exchange/text', '/exchange/none')], { peers: { weather: WEATHER } }),

  program('somebody who looks at every question on its way out', `${RECORDS}
@Component class Seen { final List<String> lines = new CopyOnWriteArrayList<>(); }
@Component class Stamp implements ClientHttpRequestInterceptor { private final Seen seen; Stamp(Seen seen) { this.seen = seen; }
  @Override public ClientHttpResponse intercept(HttpRequest request, byte[] body, ClientHttpRequestExecution execution) throws IOException { seen.lines.add("stamp " + request.getMethod() + " " + request.getURI().getPath() + " " + body.length); request.getHeaders().set("X-Request-Id", "r-1"); request.getHeaders().add("X-Seen", "stamp"); ClientHttpResponse answer = execution.execute(request, body); seen.lines.add("stamp got " + answer.getStatusCode().value()); return answer; } }
@RestController class Front { private final RestClient http; private final Seen seen; private int tries = 0;
  Front(RestClient.Builder b, Stamp stamp, Seen seen, @Value("\${WEATHER_URL}") String url) { this.seen = seen; http = b.baseUrl(url).requestInterceptor(stamp).requestInterceptor((q, body, on) -> { seen.lines.add("second " + q.getHeaders().getFirst("X-Request-Id")); if (q.getURI().getPath().equals("/refuse")) throw new IOException("not today"); if (q.getURI().getPath().equals("/stop")) throw new IllegalArgumentException("never"); return on.execute(q, body); })
    .requestInterceptors(all -> all.add((q, body, on) -> { ClientHttpResponse a = on.execute(q, body); int n = 1; while (a.getStatusCode().is5xxServerError() && n < 3) { a.close(); a = on.execute(q, body); n++; } seen.lines.add("tried " + n); return a; })).build(); }
  @GetMapping("/echo") Object echo() { return http.get().uri("/echo").retrieve().body(new ParameterizedTypeReference<Map<String, Object>>() { }); }
  @PostMapping("/echo") Object send(@RequestBody Place p) { return http.post().uri("/echo").body(p).retrieve().body(new ParameterizedTypeReference<Map<String, Object>>() { }); }
  @GetMapping("/broken") Object broken() { return http.get().uri("/broken").retrieve().body(String.class); }
  @GetMapping("/go/{path}") Object go(@PathVariable String path) { return http.get().uri("/{p}", path).retrieve().body(String.class); }
  @GetMapping("/seen") List<String> seen() { List<String> all = List.copyOf(seen.lines); seen.lines.clear(); return all; } }`, [['GET', '/echo'], ['GET', '/seen'], ['POST', '/echo', { body: { name: 'Rye' } }], ['GET', '/seen'], ['GET', '/broken'], ['GET', '/seen'], ['GET', '/go/refuse'], ['GET', '/seen'], ['GET', '/go/stop'], ['GET', '/seen']], { peers: { weather: WEATHER } }),

  program('a computer without power', `${RECORDS}
@RestController class Front { private final RestClient http; Front(RestClient.Builder b, @Value("\${WEATHER_URL}") String url) { http = b.baseUrl(url).build(); }
  @GetMapping("/ask") String ask() { try { return http.get().uri("/text").retrieve().body(String.class); } catch (ResourceAccessException e) { Throwable c = e.getCause(); return c.getClass().getName() + " | " + c.getMessage() + " | " + (c instanceof HttpConnectTimeoutException) + (c instanceof HttpTimeoutException) + (c instanceof ConnectException) + " | " + e.getMessage().replaceAll("http://[^/]+", ""); } } }`,
  [...get('/ask'), ['DO', t => t.unplug('weather')], ...get('/ask', '/ask'), ['DO', t => t.start('weather')], ...get('/ask'), ['DO', t => t.stop('weather')], ...get('/ask')], { dark: true, peers: { weather: WEATHER }, settings: 'spring.http.clients.connect-timeout=300ms\nspring.http.clients.read-timeout=2s' }),
  // Spring gives this one a message or none, depending on who is faster: whoever looks at the clock, or whoever takes the question back.
  program('no power, and no time limit for picking up', `${RECORDS}
@RestController class Front { private final RestClient http; Front(RestClient.Builder b, @Value("\${WEATHER_URL}") String url) { http = b.baseUrl(url).build(); }
  @GetMapping("/ask") String ask() { try { return http.get().uri("/text").retrieve().body(String.class); } catch (ResourceAccessException e) { return e.getCause().getClass().getName(); } } }`,
  [['DO', t => t.unplug('weather')], ...get('/ask')], { dark: true, peers: { weather: WEATHER }, settings: 'spring.http.clients.read-timeout=700ms' }),

  program('how long it waits', `${RECORDS}
@Component class Plain { final RestClient http; Plain(RestClient.Builder b, @Value("\${WEATHER_URL}") String url) { http = b.baseUrl(url).build(); } }
@Component class Patient { final RestClient http; Patient(RestClient.Builder b, @Value("\${WEATHER_URL}") String url) { JdkClientHttpRequestFactory f = new JdkClientHttpRequestFactory(); f.setReadTimeout(Duration.ofMillis(1500)); http = b.baseUrl(url).requestFactory(f).build(); } }
@RestController class Front { private final Plain plain; private final Patient patient; Front(Plain plain, Patient patient) { this.plain = plain; this.patient = patient; }
  @GetMapping("/plain") Object plain() { return plain.http.get().uri("/text").retrieve().body(String.class); }
  @GetMapping("/patient") Object patient() { return patient.http.get().uri("/text").retrieve().body(String.class); }
  @GetMapping("/caught") String caught() { try { return plain.http.get().uri("/text").retrieve().body(String.class); } catch (ResourceAccessException e) { return e.getCause().getClass().getSimpleName() + " " + (e.getCause() instanceof IOException) + " " + (e.getMostSpecificCause() instanceof HttpTimeoutException); } } }`,
  [...get('/plain', '/patient'), ['DO', t => t.slow('weather', 700)], ...get('/plain', '/patient', '/caught'), ['DO', t => t.slow('weather', 0)], ['DO', t => t.lose('weather', 1)], ...get('/plain'), ['DO', t => t.stop('weather')], ...get('/plain', '/caught')], { peers: { weather: { 'GET /text': 'just text' } }, settings: 'spring.http.clients.connect-timeout=1s\nspring.http.clients.read-timeout=400ms\n' }),

  program('a client without code', `${RECORDS}
@HttpExchange(accept = "application/json") interface WeatherClient {
  @GetExchange("/at/{place}") Weather at(@PathVariable String place);
  @GetExchange("/list") List<Weather> list();
  @GetExchange("/echo") Map<String, Object> echo(@RequestParam String q, @RequestParam(required = false) Integer n, @RequestHeader("X-Seen") String seen);
  @GetExchange("/echo") Map<String, Object> many(@RequestParam List<String> q);
  @PostExchange("/echo") Map<String, Object> send(@RequestBody Place place, @RequestHeader(name = "Idempotency-Key", required = false) String key);
  @PutExchange("/echo/{id}") Map<String, Object> put(@PathVariable("id") long number, @RequestBody Place place);
  @PatchExchange("/echo") Map<String, Object> patch(@RequestBody Map<String, Object> what);
  @DeleteExchange("/echo/{id}") void delete(@PathVariable long id);
  @PostExchange("/made") ResponseEntity<Made> made(@RequestBody Place place);
  @GetExchange("/none") Weather none(); @GetExchange("/none") Optional<Weather> perhaps(); @GetExchange("/empty") Weather empty(); @GetExchange("/empty") Optional<Weather> maybe();
  @HttpExchange(method = "GET", url = "/text") String text();
}
@Configuration @ImportHttpServices(group = "weather", types = WeatherClient.class) class Clients { }
@RestController class Front { private final WeatherClient weather; Front(WeatherClient weather) { this.weather = weather; }
  @GetMapping("/at/{place}") Weather at(@PathVariable String place) { return weather.at(place); } @GetMapping("/list") List<Weather> list() { return weather.list(); }
  @GetMapping("/echo") Object echo() { return weather.echo("a b", null, "me"); } @GetMapping("/many") Object many() { return weather.many(List.of("x", "y")); } @GetMapping("/send") Object send() { return List.of(weather.send(new Place("Rye"), "k-1"), weather.send(new Place("Rye"), null)); }
  @GetMapping("/put") Object put() { return weather.put(7, new Place("Rye")); } @GetMapping("/patch") Object patch() { return weather.patch(Map.of("a", 1)); } @GetMapping("/delete") String delete() { weather.delete(3); return "gone"; }
  @GetMapping("/made") Object made() { ResponseEntity<Made> e = weather.made(new Place("Rye")); return e.getStatusCode().value() + " " + e.getBody().id() + " " + e.getHeaders().getLocation(); }
  @GetMapping("/none") Object none() { return weather.none(); } @GetMapping("/perhaps") Object perhaps() { return weather.perhaps().isPresent(); } @GetMapping("/empty") String empty() { return "" + weather.empty(); } @GetMapping("/maybe") Object maybe() { return weather.maybe().isPresent(); } @GetMapping("/text") String text() { return weather.text(); } }`,
  get('/at/Rye', '/at/a%20b', '/list', '/echo', '/many', '/send', '/put', '/patch', '/delete', '/made', '/none', '/perhaps', '/empty', '/maybe', '/text'), { peers: { weather: WEATHER }, settings: 'spring.http.serviceclient.weather.base-url=${WEATHER_URL}\n' }),

  program('a client made by hand, and one with rules of its own', `${RECORDS}
interface WeatherClient { @GetExchange("/at/{place}") Weather at(@PathVariable String place); @GetExchange("/echo") Map<String, Object> echo(); @GetExchange("/none") Weather none(); @GetExchange("/text") String text(); }
@HttpExchange("/night") interface NightClient { @GetExchange("/text") String text(); @GetExchange String root(); }
@Configuration @ImportHttpServices(group = "night", types = NightClient.class) class Clients {
  @Bean WeatherClient weather(RestClient.Builder b, @Value("\${WEATHER_URL}") String url) { RestClient http = b.baseUrl(url).defaultHeader("X-Key", "abc").defaultStatusHandler(HttpStatusCode::is4xxClientError, (q, a) -> { throw new NoSuchElementException("nothing at " + q.getURI().getPath()); }).build(); return HttpServiceProxyFactory.builderFor(RestClientAdapter.create(http)).build().createClient(WeatherClient.class); }
  @Bean RestClientHttpServiceGroupConfigurer groups() { return groups -> groups.filterByName("night").forEachClient((group, builder) -> builder.defaultHeader("X-Key", "night " + group.name())); } }
@RestController class Front { private final WeatherClient weather; private final NightClient night; Front(WeatherClient weather, NightClient night) { this.weather = weather; this.night = night; }
  @GetMapping("/at/{place}") Weather at(@PathVariable String place) { return weather.at(place); } @GetMapping("/echo") Object echo() { return weather.echo(); } @GetMapping("/none") Object none() { return weather.none(); } @GetMapping("/slow") Object slow() { return weather.text(); }
  @GetMapping("/night") String night() { return night.text(); } @GetMapping("/root") String root() { return night.root(); } }`,
  [...get('/at/Rye', '/echo', '/none', '/night', '/root'), ['DO', t => t.slow('weather', 600)], ...get('/slow', '/night')], { peers: { weather: { ...WEATHER, 'GET /night/text': ({ headers }) => headers['x-key'], 'GET /night': 'the root' } }, settings: 'spring.http.serviceclient.night.base-url=${WEATHER_URL}\nspring.http.serviceclient.night.read-timeout=300ms\n' }),

  program('something for all clients at once', `${RECORDS}
@Component class Mark implements RestClientCustomizer { public void customize(RestClient.Builder b) { b.defaultHeader("X-Key", "all").requestInterceptor((q, body, on) -> { q.getHeaders().add("X-Seen", "class"); return on.execute(q, body); }); } }
@HttpExchange interface EchoClient { @GetExchange("/echo") Map<String, Object> echo(); }
@Configuration @ImportHttpServices(group = "echoes", types = EchoClient.class) class Clients { @Bean @Order(1) RestClientCustomizer first() { return b -> b.requestInterceptor((q, body, on) -> { q.getHeaders().add("X-Seen", "lambda"); return on.execute(q, body); }); } }
@RestController class Front { private final RestClient http; private final RestClient plain; private final EchoClient echoes; Front(RestClient.Builder b, EchoClient echoes, @Value("\${WEATHER_URL}") String url) { http = b.baseUrl(url).build(); plain = RestClient.create(url); this.echoes = echoes; }
  @GetMapping("/built") Object built() { return http.get().uri("/echo").retrieve().body(Map.class); } @GetMapping("/plain") Object plain() { return plain.get().uri("/echo").retrieve().body(Map.class); } @GetMapping("/face") Object face() { return echoes.echo(); } }`,
  get('/built', '/plain', '/face'), { peers: { weather: WEATHER }, settings: 'spring.http.serviceclient.echoes.base-url=${WEATHER_URL}\nspring.http.serviceclient.echoes.default-header.X-Api-Version=9\n' }),

  program('an address that nobody has set', `${RECORDS}
@HttpExchange interface EchoClient { @GetExchange("/echo") Map<String, Object> echo(); }
@Configuration @ImportHttpServices(EchoClient.class) class Clients { }
@RestController class Front { private final EchoClient echoes; Front(EchoClient echoes) { this.echoes = echoes; } @GetMapping("/face") Object face() { return echoes.echo(); } }`, get('/face'), { peers: { weather: WEATHER } }),
  ...['header=X-Api-Version', 'query-parameter=v', 'path-segment=0', 'media-type-parameter[application/json]=v'].map(use => program(`versions by ${use.split(/[=[]/)[0]}`, `record Trip(String place, int cents) { } record Cash(int amount, String currency) { } record NewTrip(String place, Cash price) { }
@RestController ${/path/.test(use) ? '@RequestMapping("/{version}")' : ''} class Trips {
  @GetMapping(path = "/trips", version = "1") Trip one() { return new Trip("Rye", 450); }
  @GetMapping(path = "/trips", version = "1.2+") Trip oneTwo() { return new Trip("Rye 1.2+", 450); }
  @GetMapping(path = "/trips", version = "2") NewTrip two() { return new NewTrip("Rye", new Cash(450, "EUR")); }
  @GetMapping("/any") String any() { return "any"; }
  @GetMapping(path = "/late", version = "2+") String late() { return "late"; }
  @GetMapping(path = "/old", version = "1") String old() { return "old"; }
  @PostMapping(path = "/trips", version = "2") String make(@RequestBody Trip t) { return "made " + t.place(); }
}`, versioned(use).filter(([, , o]) => !/;v=$/.test(o?.headers?.accept ?? '')), { advice: !/query/.test(use), settings: `spring.mvc.apiversion.use.${use}\n` })),
  program('versions with a default, and one on its way out', `
@Configuration class Old { @Bean ApiVersionDeprecationHandler farewell() { StandardApiVersionDeprecationHandler h = new StandardApiVersionDeprecationHandler(); h.configureVersion("1").setDeprecationDate(ZonedDateTime.parse("2026-01-01T00:00:00Z")).setSunsetDate(ZonedDateTime.parse("2027-01-01T00:00:00Z")).setSunsetLink(URI.create("https://trips.example/v2")).setDeprecationLink(URI.create("https://trips.example/why"), MediaType.TEXT_PLAIN); return h; } }
@RestController class Trips { @GetMapping(path = "/trips", version = "1") String one() { return "one"; } @GetMapping(path = "/trips", version = "2") String two() { return "two"; } @GetMapping("/any") String any() { return "any"; } @GetMapping(path = "/late", version = "1") Object late() { throw new ResponseStatusException(HttpStatus.CONFLICT, "too late"); } }`, versioned('header=X-Api-Version'), { settings: 'spring.mvc.apiversion.use.header=X-Api-Version\nspring.mvc.apiversion.default=1\n' }),
  program('versions that need not be there', '@RestController class Trips { @GetMapping(path = "/trips", version = "1") String one() { return "one"; } @GetMapping(path = "/trips", version = "2") String two() { return "two"; } @GetMapping("/any") String any() { return "any"; } @PutMapping("/trips") String put() { return "put"; } @GetMapping("/trips") String none() { return "none"; } @GetMapping(path = "/old", version = "1") String old1() { return "old 1"; } @GetMapping(path = "/old", version = "2") String old2() { return "old 2"; } }', versioned('header=X-Api-Version'), { advice: false, settings: 'spring.mvc.problemdetails.enabled=true\nspring.mvc.apiversion.use.header=X-Api-Version\nspring.mvc.apiversion.required=false\nspring.mvc.apiversion.supported=1,2,7\n' }),
  program('a client that says which version it wants', `
@HttpExchange interface EchoClient { @GetExchange(url = "/echo", version = "3") Map<String, Object> three(); @GetExchange("/echo") Map<String, Object> none(); }
@RestController class Front { private final RestClient.Builder b; Front(RestClient.Builder b, @Value("\${WEATHER_URL}") String url) { this.b = b.baseUrl(url); }
  Object ask(RestClient c, String v) { return v == null ? c.get().uri("/echo").retrieve().body(Map.class) : c.get().uri("/echo").apiVersion(v).retrieve().body(Map.class); }
  @GetMapping("/header") Object header() { RestClient c = b.clone().apiVersionInserter(ApiVersionInserter.useHeader("X-Api-Version")).defaultApiVersion("1.1").build(); return List.of(ask(c, null), ask(c, "2")); }
  @GetMapping("/query") Object query() { RestClient c = b.clone().apiVersionInserter(ApiVersionInserter.useQueryParam("v")).build(); return List.of(ask(c, null), ask(c, "2")); }
  @GetMapping("/path") Object path() { RestClient c = b.clone().apiVersionInserter(ApiVersionInserter.usePathSegment(0)).build(); return ask(c, "v2"); }
  @GetMapping("/nothing") Object nothing() { return ask(b.clone().build(), "2"); }
  @GetMapping("/face") Object face() { EchoClient e = HttpServiceProxyFactory.builderFor(RestClientAdapter.create(b.clone().apiVersionInserter(ApiVersionInserter.useHeader("X-Api-Version")).build())).build().createClient(EchoClient.class); return List.of(e.three(), e.none()); } }`,
  get('/header', '/query', '/path', '/nothing', '/face'), { peers: { weather: WEATHER } }),

  program('somebody else answers for each kind of trouble', `
@RestControllerAdvice class Each { @ExceptionHandler(HttpClientErrorException.NotFound.class) ResponseEntity<String> none(HttpClientErrorException.NotFound e) { return ResponseEntity.status(404).body("none " + e.getClass().getSimpleName() + " " + (e.getClass() == HttpClientErrorException.NotFound.class) + " " + e.getClass().getName()); }
  @ExceptionHandler({HttpServerErrorException.ServiceUnavailable.class, ResourceAccessException.class}) ResponseEntity<String> away(RestClientException e) { return ResponseEntity.status(503).body("away " + e.getClass().getSimpleName()); }
  @ExceptionHandler ResponseEntity<String> client(HttpClientErrorException e) { return ResponseEntity.status(e.getStatusCode()).body("client " + e.getClass().getSimpleName()); } }
@RestController class Front { private final RestClient http; Front(RestClient.Builder b, @Value("\${WEATHER_URL}") String url) { http = b.baseUrl(url).build(); }
  @GetMapping("/{path}") Object ask(@PathVariable String path) { return http.get().uri("/" + path).retrieve().body(String.class); }
  @GetMapping("/post") Object post() { return http.post().uri("/bad").retrieve().body(String.class); } }`,
  [...get('/none', '/broken', '/text', '/nowhere', '/post'), ['DO', t => t.stop('weather')], ...get('/text')], { peers: { weather: WEATHER }, advice: false }),

  program('sent somewhere else', `
@RestController class Front { private final RestClient http; Front(RestClient.Builder b, @Value("\${WEATHER_URL}") String url) { http = b.baseUrl(url).build(); }
  @RequestMapping("/{path}") Object ask(HttpMethod method, @PathVariable String path, @RequestBody(required = false) byte[] body) { RestClient.RequestBodySpec q = http.method(method).uri("/" + path).header("X-Key", "k"); if (body != null) q.contentType(MediaType.TEXT_PLAIN).body(body);
    return q.exchange((x, a) -> List.of(a.getStatusCode().value(), String.valueOf(a.getHeaders().getFirst("Location")), new String(a.getBody().readAllBytes()))); } }`,
  [...get('/old', '/lost', '/same', '/round'), ...[['POST', '/old'], ['PUT', '/old'], ['DELETE', '/old'], ['POST', '/keep'], ['PUT', '/keep']].map(([m, p]) => [m, p, m === 'DELETE' ? {} : { rawBody: 'hello', headers: { 'content-type': 'text/plain' } }])], { peers: { weather: MOVED } }),

  program('sent somewhere else, and staying at home', `
@RestController class Front { private final RestClient http; Front(RestClient.Builder b, @Value("\${WEATHER_URL}") String url) { http = b.baseUrl(url).build(); }
  @RequestMapping("/{path}") Object ask(HttpMethod method, @PathVariable String path, @RequestBody(required = false) byte[] body) { RestClient.RequestBodySpec q = http.method(method).uri("/" + path).header("X-Key", "k"); if (body != null) q.contentType(MediaType.TEXT_PLAIN).body(body);
    return q.exchange((x, a) -> List.of(a.getStatusCode().value(), String.valueOf(a.getHeaders().getFirst("Location")), new String(a.getBody().readAllBytes()))); } }`,
  [...get('/old', '/lost', '/same', '/round'), ...[['POST', '/old'], ['PUT', '/old'], ['DELETE', '/old'], ['POST', '/keep'], ['PUT', '/keep']].map(([m, p]) => [m, p, m === 'DELETE' ? {} : { rawBody: 'hello', headers: { 'content-type': 'text/plain' } }])], { peers: { weather: MOVED }, settings: 'spring.http.clients.redirects=dont-follow\n' }),

  program('sent somewhere else, without the help of Spring Boot', `
@RestController class Front { private final RestClient http; Front(RestClient.Builder b, @Value("\${WEATHER_URL}") String url) { http = RestClient.create(url); }
  @RequestMapping("/{path}") Object ask(HttpMethod method, @PathVariable String path, @RequestBody(required = false) byte[] body) { RestClient.RequestBodySpec q = http.method(method).uri("/" + path).header("X-Key", "k"); if (body != null) q.contentType(MediaType.TEXT_PLAIN).body(body);
    return q.exchange((x, a) -> List.of(a.getStatusCode().value(), String.valueOf(a.getHeaders().getFirst("Location")), new String(a.getBody().readAllBytes()))); } }`,
  [...get('/old', '/lost', '/same', '/round'), ...[['POST', '/old'], ['PUT', '/old'], ['DELETE', '/old'], ['POST', '/keep'], ['PUT', '/keep']].map(([m, p]) => [m, p, m === 'DELETE' ? {} : { rawBody: 'hello', headers: { 'content-type': 'text/plain' } }])], { peers: { weather: MOVED } }),

  program('sent somewhere, and a request read piece by piece', `
@RestController class Front {
  @RequestMapping("/read/{n}") Object read(@PathVariable int n, HttpServletRequest q) throws IOException { InputStream in = q.getInputStream(); byte[] first = in.readNBytes(n); byte[] rest = in.readAllBytes(); return List.of(q.getContentLengthLong(), first.length, rest.length, new String(first), in.read()); }
  @RequestMapping("/names") Object names(@RequestHeader HttpHeaders h, HttpServletRequest q) { List<String> names = new ArrayList<>(); for (String n : h.headerNames()) if (n.toLowerCase().startsWith("x-")) names.add(n.toLowerCase() + "=" + String.join("|", h.get(n))); Collections.sort(names); HttpHeaders own = new HttpHeaders(); own.add("Set-Cookie", "a=1"); own.add("Set-Cookie", "b=2"); own.addAll(h); own.remove("x-one"); own.set("x-two", "changed"); return List.of(names, own.getFirst("X-TWO"), own.containsHeader("X-One"), own.get("set-cookie"), q.getRemoteAddr().isEmpty(), q.getScheme()); } }`,
  [['POST', '/read/3', { rawBody: 'hello', headers: { 'content-type': 'text/plain' } }], ['POST', '/read/99', { rawBody: 'hello', headers: { 'content-type': 'text/plain' } }], ['POST', '/read/0', { rawBody: 'hello', headers: { 'content-type': 'text/plain' } }], ['PUT', '/read/2', { body: { a: 'é' } }], ['GET', '/read/3'], ['GET', '/names', { headers: { 'X-One': '1', 'X-Two': 'a, b', 'x-three': '3' } }]], {}),

  program('one comes while another is still busy', `
@RestController class Front { private final RestClient http; private final AtomicInteger inside = new AtomicInteger(); private final Semaphore two = new Semaphore(2); Front(RestClient.Builder b, @Value("\${WEATHER_URL}") String url) { http = b.baseUrl(url).build(); }
  @GetMapping("/go/{who}") Object go(@PathVariable String who) { if (!two.tryAcquire()) return "full"; MDC.put("who", who); inside.incrementAndGet(); Thread me = Thread.currentThread(); try { String sky = http.get().uri("/text").retrieve().body(String.class); return List.of(who, MDC.get("who"), inside.get(), sky, me == Thread.currentThread()); } finally { inside.decrementAndGet(); MDC.clear(); two.release(); } }
  @GetMapping("/inside") Object inside() { return List.of(inside.get(), String.valueOf(MDC.get("who"))); } }`,
  [...get('/inside', '/go/a', '/inside'), ['DURING', 'weather', get('/inside', '/go/b', '/inside')], ...get('/go/a', '/inside'), ['DURING', 'weather', [['GET', '/go/b']]], ...get('/go/c', '/inside')], { peers: { weather: WEATHER } }),

  program('everything through one method', `
@RestController class Door { private final RestClient http; private final String home; Door(RestClient.Builder b, @Value("\${WEATHER_URL}") String url) { http = b.build(); home = url; }
  static final Set<String> LEFT = Set.of("host", "connection", "content-length", "user-agent", "accept-encoding", "accept-language", "sec-fetch-mode", "transfer-encoding", "keep-alive", "date", "accept");
  @GetMapping("/own") String own() { return "own"; }
  @RequestMapping("/bare") Object bare(HttpHeaders headers) { return headers.isEmpty(); }
  @RequestMapping("/show/**") Object show(HttpMethod method, HttpServletRequest q, @RequestHeader HttpHeaders headers, @RequestBody(required = false) byte[] body) { Map<String, Object> all = new TreeMap<>(); headers.forEach((k, v) -> { if (!LEFT.contains(k.toLowerCase())) all.put(k.toLowerCase(), v); }); return List.of(method.name(), q.getRequestURI(), String.valueOf(q.getQueryString()), all, body == null ? -1 : body.length, q.getScheme(), !q.getServerName().isEmpty(), q.getServerPort() > 0, headers.containsHeader("host")); }
  @RequestMapping("/**") ResponseEntity<byte[]> all(HttpMethod method, HttpServletRequest q, @RequestHeader HttpHeaders headers, @RequestBody(required = false) byte[] body) { String query = q.getQueryString() == null ? "" : "?" + q.getQueryString(); HttpHeaders on = new HttpHeaders(); headers.forEach((k, v) -> { if (!LEFT.contains(k.toLowerCase())) on.put(k, v); }); on.add("X-Seen", "door"); on.add("X-Seen", "again");
    RestClient.RequestBodySpec spec = http.method(method).uri(URI.create(home + q.getRequestURI() + query)).headers(h -> h.addAll(on)); if (body != null) spec.body(body);
    return spec.exchange((x, a) -> { HttpHeaders back = new HttpHeaders(); a.getHeaders().forEach((k, v) -> { if (!LEFT.contains(k.toLowerCase())) back.put(k, v); }); back.set("Via", "door"); return ResponseEntity.status(a.getStatusCode()).headers(back).body(a.getBody().readAllBytes()); }); } }`,
  [...get('/own', '/bare', '/show/a%20b/c?x=1&y=%26', '/at/a%20b', '/echo?q=a%26b+c', '/none', '/broken', '/text', '/empty', '/nowhere', '/'), ['POST', '/show', { body: { a: 'é' }, headers: { 'X-Key': 'one, two' } }], ['POST', '/echo', { body: { a: 'é' }, headers: { 'X-Key': 'k', Authorization: 'Bearer x' } }], ['POST', '/made', { body: {} }], ['PUT', '/echo/7', { rawBody: 'plain', headers: { 'content-type': 'text/plain' } }], ['DELETE', '/echo/7'], ['POST', '/bad', { body: {} }], ['PATCH', '/echo'], ['HEAD', '/text'], ['OPTIONS', '/text'], ['HEAD', '/own'], ['OPTIONS', '/own'], ['HEAD', '/echo']], { peers: { weather: WEATHER } }),
]

/** What a header says, without what differs each time. */
const steady = headers => Object.fromEntries(Object.entries(headers ?? {}).filter(([k]) => !/stacktrace|timestamp|partition|offset|__TypeId__|retry_topic-attempts/.test(k)).sort(([a], [b]) => (a < b ? -1 : 1)))

/** Asks a program everything, and writes down what comes back, and what its neighbour heard. */
async function play(p, t) {
  const said = []
  let meanwhile = null
  for (const [name, routes] of Object.entries(p.routes)) await t.service(name, routes)
  for (const [method, url, options] of p.requests) {
    if (method === 'WAIT') { await t.forward(url); continue }
    if (method === 'DO') { await url(t); continue }
    // Something is said in a topic, everybody has heard it, and what's in a topic by now.
    if (method === 'TELL') { await t.tell(url, ...options); continue }
    if (method === 'SETTLE') { await t.settle(); continue }
    if (method === 'EVENTS') { said.push({ request: `events ${url}`, events: (await t.events(url)).map(e => ({ key: e.key, value: e.value, partition: e.partition, headers: steady(e.headers) })).sort((a, b) => (options ? (a.key < b.key ? -1 : 1) : 0)) }); continue }
    // Whoever is asked next is still busy, and this one comes in between.
    if (method === 'DURING') { meanwhile = [options, t.during(url, ...options.map(([m, u]) => () => t.http(m, u)))]; continue }
    const before = t.calls(p.peers[0]).length
    const reply = seen(await t.http(method, url, options))
    const nobody = p.dark || /ConnectException|away ResourceAccess/.test(JSON.stringify(reply.body)) // Ours writes down who was called, even if nobody answered.
    const asked = p.peers.length === 1 && !nobody ? t.calls(p.peers[0]).slice(before).map(c => `${c.method} ${c.path}`) : undefined
    said.push({ request: `${method} ${url}`, ...reply, asked }, ...(meanwhile?.[1].map((r, i) => ({ request: `meanwhile ${meanwhile[0][i].join(' ')}`, ...seen(r) })) ?? []))
    meanwhile = null
  }
  // Each program is in a package of its own there. And our network cuts a call off in another place than the real one.
  return JSON.parse(JSON.stringify(said).replace(/\bfront\d+\./g, '').replace(/"timestamp":"[^"]*"/g, '"timestamp":""').replace(/parsing HTTP\/1\.1 status line, receiving \[HTTP\/1\.1 2\], parser state \[STATUS_LINE\]/g, 'HTTP/1.1 header parser received no bytes'))
}
export async function ours(p) {
  let said = []
  const result = await grade({ level: { ...p, tests: [{ name: p.name, run: async t => { said = await play(p, t) } }] }, files: {} })
  if (result.error || !result.tests[0].ok) throw new Error(`Ours: ${JSON.stringify(result.error ?? result.tests[0].message)}`)
  return said
}
/** What the real ones answered: every run of `npm run check:services -- clients` writes it down, and tests/clients.test.js asks ours for the same. */
export function compared(PROGRAMS, file) {
  const ANSWERS = new URL(file, import.meta.url)
  const answers = () => (existsSync(ANSWERS) ? JSON.parse(readFileSync(ANSWERS, 'utf8')) : {})
  function remember(name, real) {
    const all = { ...answers(), [name]: real }
    writeFileSync(ANSWERS, `{\n${PROGRAMS.filter(p => all[p.name]).map(p => `${JSON.stringify(p.name)}: [\n${all[p.name].map(r => JSON.stringify(r)).join(',\n')}]`).join(',\n')}\n}\n`)
  }
  /** One check for each program: `run` gets the world with the real one. */
  const checks = (part = '') => PROGRAMS.filter(p => part.split('|').some(w => p.name.includes(w))).map(p => ({ ...p, tests: [{ name: p.name, async run(t) {
    const real = await play(p, t)
    if (process.env.SHOW) console.log(`${p.name}\n${real.map(r => `   ${r.request}  ${JSON.stringify({ ...r, request: undefined }).slice(0, 900)}`).join('\n')}`)
    remember(p.name, real)
    const mine = await ours(p)
    const differ = real.flatMap((r, i) => (JSON.stringify(r) === JSON.stringify(mine[i]) ? [] : [`${r.request}\n      real: ${JSON.stringify({ ...r, request: undefined })}\n      ours: ${JSON.stringify({ ...mine[i], request: undefined })}`]))
    if (differ.length) throw new Error(differ.join('\n    '))
  } }] }))
  return { answers, checks }
}
export const { answers, checks: clientChecks } = compared(PROGRAMS, 'client-answers.json')
