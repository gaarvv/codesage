// Programs about logins, cookies, tokens and other websites. Each is played by a browser that keeps its
// cookies, once on real Spring Boot and once on ours. `stranger` is somebody else, {{csrf}} the token in
// the last page and {{t}} the last token that was made.
const PEOPLE = `@Configuration class People {
  @Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(); }
  @Bean UserDetailsService users(PasswordEncoder encoder) { return new InMemoryUserDetailsManager(User.withUsername("ada").password(encoder.encode("blue-train")).roles("TRAVELLER").build(), User.withUsername("bo").password(encoder.encode("red-signal")).roles("STAFF").build()); }
}
`
const CONTROLLER = `@RestController class Desk {
  @GetMapping("/open") String open() { return "open"; }
  @GetMapping("/me") String me(Principal me) { return me.getName(); }
  @GetMapping("/roles") List<String> roles(Authentication me) { return me.getAuthorities().stream().map(GrantedAuthority::getAuthority).sorted().toList(); }
  @PostMapping("/buy") String buy(Principal me) { return "sold to " + (me == null ? "nobody" : me.getName()); }
  @PostMapping("/hook") String hook() { return "thanks"; }
  @GetMapping("/crash") String crash() { throw new IllegalStateException("boom"); }
}
`
const chain = (lines, more = '') => `@Configuration class SecurityConfig { @Bean SecurityFilterChain rules(HttpSecurity http) throws Exception { return http${lines}.build(); } ${more} }\n`
const OPEN = '.authorizeHttpRequests(auth -> auth.requestMatchers("/error", "/open", "/hook").permitAll().anyRequest().authenticated())'
const basic = (n, p) => ({ authorization: `Basic ${btoa(`${n}:${p}`)}` })
const XHR = { 'x-requested-with': 'XMLHttpRequest' }
const JWT = `@Bean JwtEncoder encoder(@Value("${'$'}{jwt.secret}") String secret) { return NimbusJwtEncoder.withSecretKey(key(secret)).build(); }
  @Bean JwtDecoder decoder(@Value("${'$'}{jwt.secret}") String secret) { return NimbusJwtDecoder.withSecretKey(key(secret)).build(); }
  private SecretKey key(String secret) { return new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"); }`
const TOKENS = `@RestController class Mint { private final JwtEncoder encoder; Mint(JwtEncoder encoder) { this.encoder = encoder; }
  @PostMapping("/token") String token(Authentication me) { Instant now = Instant.now(); String scope = me.getAuthorities().stream().map(GrantedAuthority::getAuthority).collect(Collectors.joining(" ")); return encoder.encode(JwtEncoderParameters.from(JwtClaimsSet.builder().issuer("self").issuedAt(now).expiresAt(now.plusSeconds(300)).subject(me.getName()).claim("scope", scope).build())).getTokenValue(); }
  @GetMapping("/mint") String mint(@RequestParam String name, @RequestParam String scope, @RequestParam long minutes) { Instant now = Instant.now(); return encoder.encode(JwtEncoderParameters.from(JwtClaimsSet.builder().issuedAt(now.minusSeconds(3600)).expiresAt(now.plusSeconds(60 * minutes)).subject(name).claim("scope", scope).build())).getTokenValue(); }
  @GetMapping("/who") Map<String, Object> who(@AuthenticationPrincipal Jwt jwt, Authentication me) { return new TreeMap<>(Map.of("subject", jwt.getSubject(), "scope", jwt.getClaimAsString("scope"), "name", me.getName(), "authorities", me.getAuthorities().stream().map(GrantedAuthority::getAuthority).sorted().toList(), "claims", jwt.getClaims().keySet().stream().sorted().toList(), "headers", jwt.getHeaders().toString())); }
  @GetMapping("/staff") String staff() { return "staff"; } }
`
const CORS = `@Bean CorsConfigurationSource corsConfigurationSource() { CorsConfiguration config = new CorsConfiguration(); config.setAllowedOrigins(List.of("https://shop.example")); config.setAllowedMethods(List.of("GET", "POST")); config.setAllowedHeaders(List.of("Authorization", "Content-Type")); config.setMaxAge(3600L); UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource(); source.registerCorsConfiguration("/**", config); return source; }`
const SHOP = { origin: 'https://shop.example' }
const EVIL = { origin: 'https://evil.example' }
const ask = (who, method, headers) => ({ ...who, 'access-control-request-method': method, ...(headers && { 'access-control-request-headers': headers }) })
const CORSED = [['GET', '/open', { headers: SHOP }], ['GET', '/open', { headers: EVIL }], ['GET', '/open'], ['OPTIONS', '/me', { headers: ask(SHOP, 'GET', 'authorization') }], ['OPTIONS', '/me', { headers: ask(EVIL, 'GET', 'authorization') }], ['GET', '/me', { headers: SHOP }], ['OPTIONS', '/buy', { headers: ask(SHOP, 'POST', 'authorization,content-type') }], ['OPTIONS', '/buy', { headers: ask(SHOP, 'DELETE') }], ['OPTIONS', '/buy', { headers: ask(SHOP, 'POST', 'x-strange') }], ['GET', '/me', { headers: { ...SHOP, ...basic('ada', 'blue-train') } }], ['DELETE', '/buy', { headers: { ...SHOP, ...basic('ada', 'blue-train') } }], ['OPTIONS', '/buy', { headers: SHOP }], ['OPTIONS', '/nowhere', { headers: ask(SHOP, 'GET') }]]
export const SECURITY = [
  { name: 'form login, csrf spa', code: PEOPLE + CONTROLLER + chain(`.csrf(csrf -> csrf.spa().ignoringRequestMatchers("/hook")).formLogin(Customizer.withDefaults())${OPEN}`), requests: [
    ['GET', '/me'], ['GET', '/me', { headers: { accept: 'text/html' } }], ['GET', '/me', { headers: { accept: 'application/json' } }], ['GET', '/me', { headers: XHR }], ['GET', '/open'], ['GET', '/login'],
    ['POST', '/login', { form: { username: 'ada', password: 'wrong', _csrf: '{{csrf}}' } }], ['POST', '/login', { form: { username: 'ada', password: 'blue-train' } }], ['POST', '/login', { form: { username: 'ada', password: 'blue-train' }, headers: { 'X-XSRF-TOKEN': '{{csrf}}' } }],
    ['POST', '/login', { form: { username: 'ada', password: 'blue-train' }, token: true }],
    ['GET', '/me'], ['GET', '/roles'], ['POST', '/buy'], ['POST', '/buy', { token: true }], ['POST', '/buy', { headers: { 'X-XSRF-TOKEN': 'made-up' } }], ['POST', '/hook', { stranger: true }], ['POST', '/buy', { stranger: true }],
    ['POST', '/logout', { token: true }], ['GET', '/me'] ] },
  { name: 'form login, csrf off', code: PEOPLE + CONTROLLER + chain(`.csrf(csrf -> csrf.disable()).formLogin(Customizer.withDefaults())${OPEN}`), requests: [
    ['POST', '/login', { form: { username: 'ada', password: 'blue-train' } }], ['GET', '/me'], ['POST', '/buy'], ['GET', '/logout'], ['GET', '/me'], ['POST', '/buy', { stranger: true }], ['GET', '/me', { headers: { cookie: 'JSESSIONID=ABC' }, stranger: true }] ] },
  { name: 'form login, csrf default', code: PEOPLE + CONTROLLER + chain(`.formLogin(Customizer.withDefaults())${OPEN}`), requests: [
    ['GET', '/me'], ['GET', '/login'], ['POST', '/login', { form: { username: 'ada', password: 'blue-train', _csrf: '{{csrf}}' } }], ['GET', '/me'], ['POST', '/buy'], ['GET', '/logout'], ['POST', '/logout'] ] },
  { name: 'nothing but rules', code: PEOPLE + CONTROLLER + chain(`.csrf(csrf -> csrf.disable())${OPEN}`), requests: [['GET', '/me'], ['GET', '/me', { headers: basic('ada', 'blue-train') }], ['POST', '/logout'], ['GET', '/crash']] },
  { name: 'form and basic', code: PEOPLE + CONTROLLER + chain(`.csrf(csrf -> csrf.disable()).formLogin(Customizer.withDefaults()).httpBasic(Customizer.withDefaults())${OPEN}`), requests: [['GET', '/me'], ['GET', '/me', { headers: { accept: 'text/html' } }], ['GET', '/me', { headers: { accept: 'application/json' } }], ['GET', '/me', { headers: XHR }], ['GET', '/me', { headers: basic('ada', 'blue-train') }], ['GET', '/me', { headers: basic('ada', 'x') }], ['GET', '/roles', { headers: basic('bo', 'red-signal') }], ['POST', '/logout']] },
  { name: 'entry point', code: PEOPLE + CONTROLLER + chain(`.csrf(csrf -> csrf.disable()).exceptionHandling(e -> e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))${OPEN}`), requests: [['GET', '/me'], ['GET', '/crash'], ['GET', '/nowhere']] },

  { name: 'jwt', settings: { 'jwt.secret': 'a-very-long-secret-that-nobody-will-ever-guess' }, code: PEOPLE + CONTROLLER + chain(`.csrf(csrf -> csrf.disable()).httpBasic(Customizer.withDefaults()).oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()))` + '.authorizeHttpRequests(auth -> auth.requestMatchers("/error", "/open").permitAll().requestMatchers("/staff").hasAuthority("SCOPE_STAFF").anyRequest().authenticated())', JWT) + TOKENS, requests: [
    ['GET', '/me'], ['POST', '/token'], ['POST', '/token', { headers: basic('ada', 'x') }], ['POST', '/token', { headers: basic('ada', 'blue-train') }],
    ['GET', '/mint?name=ada&scope=TRAVELLER&minutes=5', { headers: basic('bo', 'red-signal') }],
    ...['Bearer {{t}}', 'bearer {{t}}', 'Bearer {{t}}x', 'Bearer nonsense', 'Bearer a.b.c', 'Bearer', 'Bearer {{t}} x'].map(authorization => ['GET', '/who', { headers: { authorization } }]),
    ['GET', '/staff', { headers: { authorization: 'Bearer {{t}}' } }], ['GET', '/open', { headers: { authorization: 'Bearer nonsense' } }],
    ...[-10, 0, 5].flatMap(k => [['GET', `/mint?name=ada&scope=STAFF&minutes=${k}`, { headers: basic('bo', 'red-signal') }], ['GET', '/who', { headers: { authorization: 'Bearer {{t}}' } }]]),
    ['GET', '/staff', { headers: { authorization: 'Bearer {{t}}' } }],
  ] },
  { name: 'short key', fails: true, settings: { 'jwt.secret': 'short' }, code: PEOPLE + CONTROLLER + chain(`.csrf(csrf -> csrf.disable()).httpBasic(Customizer.withDefaults()).oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()))${OPEN}`, JWT) + TOKENS, requests: [['GET', '/mint?name=ada&scope=TRAVELLER&minutes=5', { headers: basic('bo', 'red-signal') }]] },
  { name: 'jwt only', settings: { 'jwt.secret': 'a-very-long-secret-that-nobody-will-ever-guess' }, code: PEOPLE + CONTROLLER + chain(`.csrf(csrf -> csrf.disable()).oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()))${OPEN}`, JWT), requests: [['GET', '/me'], ['GET', '/me', { headers: { accept: 'text/html' } }], ['POST', '/buy']] },
  { name: 'jwt without csrf off', settings: { 'jwt.secret': 'a-very-long-secret-that-nobody-will-ever-guess' }, code: PEOPLE + CONTROLLER + chain(`.oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()))${OPEN}`, JWT) + TOKENS, requests: [['GET', '/open'], ['GET', '/mint?name=ada&scope=STAFF&minutes=5'], ['POST', '/hook'], ['POST', '/hook', { headers: { authorization: 'Bearer x' } }]] },
  { name: 'cors', code: PEOPLE + CONTROLLER + chain(`.cors(Customizer.withDefaults()).csrf(csrf -> csrf.disable()).httpBasic(Customizer.withDefaults())${OPEN}`, CORS), requests: CORSED },
  { name: 'cors without a bean', code: PEOPLE + CONTROLLER + chain(`.cors(Customizer.withDefaults()).csrf(csrf -> csrf.disable()).httpBasic(Customizer.withDefaults())${OPEN}`), requests: CORSED.slice(0, 5) },
  { name: 'cors never asked for', code: PEOPLE + CONTROLLER + chain(`.csrf(csrf -> csrf.disable()).httpBasic(Customizer.withDefaults())${OPEN}`), requests: CORSED.slice(0, 5) },
  { name: 'cors bean only', code: PEOPLE + CONTROLLER + chain(`.csrf(csrf -> csrf.disable()).httpBasic(Customizer.withDefaults())${OPEN}`, CORS), requests: CORSED.slice(0, 5) },
  { name: 'cors without security', code: `@RestController class Desk { @GetMapping("/open") String open() { return "open"; } @CrossOrigin(origins = "https://shop.example") @GetMapping("/me") String me() { return "me"; } @PostMapping("/buy") String buy() { return "ok"; } }`, requests: CORSED.slice(0, 7) },

  { name: 'method rules', code: PEOPLE + CONTROLLER + `@EnableMethodSecurity ` + chain(`.csrf(csrf -> csrf.disable()).httpBasic(Customizer.withDefaults()).authorizeHttpRequests(auth -> auth.anyRequest().permitAll())`) + `
record Letter(String owner, String text) {}
@Service class Post {
  @PreAuthorize("hasRole('STAFF')") String staff() { return "staff"; }
  @PreAuthorize("#name == authentication.name or hasRole('STAFF')") String of(String name) { return "letters of " + name; }
  @PostAuthorize("returnObject.owner == authentication.name") Letter one(int id) { return new Letter(id == 1 ? "ada" : "bo", "hi"); }
  @PreAuthorize("isAuthenticated()") String anyone() { return "anyone"; }
  @PreAuthorize("@friends.of(#name, authentication.name)") String friend(String name) { return "friend"; }
  @PreAuthorize("hasAnyRole('STAFF', 'BOSS') and #n > 3 && !(#n == 7)") String maths(int n) { return "n" + n; }
  @PreAuthorize("denyAll()") String never() { return "never"; }
  @PreAuthorize("hasAuthority('ROLE_STAFF')") String inner() { return "inner"; }
  String around() { return inner(); }
}
@Component("friends") class Friends { boolean of(String a, String b) { return a.equals("cleo") && b.equals("ada"); } }
@RestController class Office { private final Post post; Office(Post post) { this.post = post; }
  @GetMapping("/staff") String staff() { return post.staff(); } @GetMapping("/of/{name}") String of(@PathVariable String name) { return post.of(name); } @GetMapping("/one/{id}") Letter one(@PathVariable int id) { return post.one(id); }
  @GetMapping("/anyone") String anyone() { return post.anyone(); } @GetMapping("/friend/{name}") String friend(@PathVariable String name) { return post.friend(name); } @GetMapping("/maths/{n}") String maths(@PathVariable int n) { return post.maths(n); } @GetMapping("/never") String never() { return post.never(); } @GetMapping("/around") String around() { return post.around(); }
  @GetMapping("/caught") String caught() { try { return post.staff(); } catch (AccessDeniedException e) { return e.getClass().getSimpleName() + " " + e.getMessage(); } }
  @PreAuthorize("hasRole('STAFF')") @GetMapping("/direct") String direct() { return "direct"; } }`,
    requests: ['/staff', '/of/ada', '/of/bo', '/one/1', '/one/2', '/anyone', '/friend/cleo', '/friend/bo', '/maths/5', '/maths/7', '/maths/2', '/never', '/around', '/caught', '/direct'].flatMap(u => [['GET', u], ['GET', u, { headers: basic('ada', 'blue-train') }], ['GET', u, { headers: basic('bo', 'red-signal') }]]) },
  { name: 'method rule at the start', fails: true, code: PEOPLE + `@EnableMethodSecurity ` + chain(`.httpBasic(Customizer.withDefaults())`) + `@Service class Post { @PreAuthorize("hasRole('STAFF')") public String staff() { return "staff"; } } @Component class Early implements CommandLineRunner { private final Post post; Early(Post post) { this.post = post; } public void run(String... args) { post.staff(); } }`, requests: [] },
  { name: 'method rules, handler', code: PEOPLE + CONTROLLER + `@EnableMethodSecurity ` + chain(`.csrf(csrf -> csrf.disable()).httpBasic(Customizer.withDefaults()).authorizeHttpRequests(auth -> auth.anyRequest().permitAll())`) + `
@RestController class Office { @PreAuthorize("hasRole('STAFF')") @GetMapping("/direct") String direct() { return "direct"; } } @RestControllerAdvice class Oops { @ExceptionHandler @ResponseStatus(HttpStatus.INTERNAL_SERVER_ERROR) String all(Exception e) { return e.getClass().getSimpleName() + ": " + e.getMessage(); } }`, requests: [['GET', '/direct'], ['GET', '/direct', { headers: basic('ada', 'blue-train') }]] },
  { name: 'own filter', code: PEOPLE + CONTROLLER + `
@Component class Diary { final List<String> lines = new ArrayList<>(); }
@Component class BadgeFilter extends OncePerRequestFilter { private final Diary diary; BadgeFilter(Diary diary) { this.diary = diary; }
  @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
    diary.lines.add("badge " + request.getRequestURI() + " " + SecurityContextHolder.getContext().getAuthentication());
    String badge = request.getHeader("X-Badge");
    if ("bad".equals(badge)) { response.sendError(401); return; }
    if ("worse".equals(badge)) { response.setStatus(HttpServletResponse.SC_UNAUTHORIZED); return; }
    if ("boom".equals(badge)) throw new IllegalArgumentException("no such badge");
    if ("auth".equals(badge)) throw new BadCredentialsException("bad badge");
    if (badge != null) SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(badge, null, List.of(new SimpleGrantedAuthority("ROLE_BADGE"))));
    chain.doFilter(request, response); } }
@RestController class Show { private final Diary diary; Show(Diary diary) { this.diary = diary; } @GetMapping("/diary") List<String> diary() { return diary.lines; } @GetMapping("/badges") String badges() { Authentication a = SecurityContextHolder.getContext().getAuthentication(); return a.getName() + " " + a.isAuthenticated() + " " + a.getPrincipal() + " " + a.getAuthorities().size() + " " + a.getClass().getSimpleName(); } @GetMapping("/p") String p(Principal me, Authentication a) { return me + "|" + a; } }
@Configuration class SecurityConfig { @Bean SecurityFilterChain rules(HttpSecurity http, BadgeFilter badges) throws Exception { return http.csrf(csrf -> csrf.disable()).sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS)).addFilterBefore(badges, UsernamePasswordAuthenticationFilter.class).authorizeHttpRequests(auth -> auth.requestMatchers("/error", "/open", "/diary", "/p").permitAll().requestMatchers("/badges").hasRole("BADGE").anyRequest().authenticated()).build(); } }`,
    requests: [['GET', '/me'], ['GET', '/me', { headers: { 'X-Badge': 'cleo' } }], ['GET', '/badges', { headers: { 'X-Badge': 'cleo' } }], ['GET', '/me'], ...['bad', 'worse', 'boom', 'auth'].map(b => ['GET', '/open', { headers: { 'X-Badge': b } }]), ['GET', '/crash', { headers: { 'X-Badge': 'cleo' } }], ['GET', '/nowhere', { headers: { 'X-Badge': 'cleo' } }], ['GET', '/p'], ['GET', '/diary']] },
  { name: 'manager', code: PEOPLE + CONTROLLER + chain(`.csrf(csrf -> csrf.disable()).authorizeHttpRequests(auth -> auth.anyRequest().permitAll())`, `@Bean AuthenticationManager manager(AuthenticationConfiguration config) throws Exception { return config.getAuthenticationManager(); }`) + `
@RestController class LoginDesk { private final AuthenticationManager manager; LoginDesk(AuthenticationManager manager) { this.manager = manager; }
  @PostMapping("/in") String in(@RequestParam String name, @RequestParam String password) { try { Authentication a = manager.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(name, password)); return a.getName() + " " + a.isAuthenticated() + " " + a.getCredentials() + " " + a.getAuthorities().size(); } catch (AuthenticationException e) { return e.getClass().getSimpleName() + ": " + e.getMessage(); } }
  @PostMapping("/loose") String loose() { manager.authenticate(new UsernamePasswordAuthenticationToken("ada", "x")); return "in"; } }`, requests: [['POST', '/in?name=ada&password=blue-train'], ['POST', '/in?name=ada&password=x'], ['POST', '/in?name=zed&password=x'], ['POST', '/loose']] },
  { name: 'encoders', code: `@RestController class Probe {
  private String ask(Supplier<Object> s) { try { return String.valueOf(s.get()); } catch (Exception e) { return e.getClass().getSimpleName() + ": " + e.getMessage(); } }
  @GetMapping("/a") List<String> a() { PasswordEncoder d = PasswordEncoderFactories.createDelegatingPasswordEncoder(); PasswordEncoder b = new BCryptPasswordEncoder(); String made = d.encode("pw");
    return List.of(ask(() -> d.matches("pw", "pw")), ask(() -> d.matches("pw", "{noop}pw")), ask(() -> d.matches("pw", "{md5}x")), ask(() -> d.matches("pw", "{strange}x")), ask(() -> b.matches("pw", "pw")), ask(() -> b.matches("pw", made)), ask(() -> b.matches("pw", "")), ask(() -> b.matches("pw", null)), ask(() -> d.matches("pw", null)), ask(() -> made.substring(0, 12)), ask(() -> d.upgradeEncoding("{noop}pw")), ask(() -> d.upgradeEncoding(made)), ask(() -> d.matches("pw", made)), ask(() -> b.encode(null)), ask(() -> b.matches(null, "x")), ask(() -> b.encode("x".repeat(73)).length()), ask(() -> b.matches("x".repeat(73), b.encode("x".repeat(72))))); } }`, requests: [['GET', '/a']] },
]
