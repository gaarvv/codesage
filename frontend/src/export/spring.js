// Turns the learner's files into a Spring Boot project that Maven can build.
import { bare } from '../engine/sources.js'
import { ASSERTIONS, LOOKS, MATCHERS, MOCK_CALLS, SENDS, THAT_CALLS, WITH } from '../engine/spring/calls.js'
import { address, code, readme } from './readme.js'
import { SETTINGS, withRedis } from './redis.js'

const SPRING_BOOT = '4.2.1'

/** Where every name comes from that a learner may use without an import on CodeSage. */
export const PACKAGES = {
  'java.io': 'IOException EOFException InputStream OutputStream ByteArrayInputStream ByteArrayOutputStream BufferedInputStream BufferedOutputStream Closeable UnsupportedEncodingException',
  'java.lang.annotation': 'Annotation Retention RetentionPolicy Target ElementType',
  'java.lang.reflect': 'Constructor Method Parameter Field Proxy InvocationHandler InvocationTargetException RecordComponent ParameterizedType Type',
  'java.net': 'ConnectException URI',
  'java.net.http': 'HttpConnectTimeoutException HttpTimeoutException',
  'java.nio.charset': 'StandardCharsets',
  'java.util.zip': 'CRC32',
  'java.nio.file': 'Path',
  'java.security': 'Principal MessageDigest SecureRandom GeneralSecurityException NoSuchAlgorithmException InvalidKeyException',
  'java.time': 'LocalDate LocalTime LocalDateTime Instant Duration Clock ZoneId ZoneOffset ZonedDateTime OffsetDateTime DayOfWeek DateTimeException',
  'java.time.format': 'DateTimeParseException',
  'java.time.temporal': 'ChronoUnit UnsupportedTemporalTypeException',
  'java.time.zone': 'ZoneRulesException',
  'java.util': 'UUID Base64 HexFormat Collection List Set Map Optional ArrayList LinkedList HashSet LinkedHashSet TreeSet HashMap LinkedHashMap TreeMap Arrays Collections Comparator Objects NoSuchElementException Iterator Queue Deque ArrayDeque PriorityQueue Stack SortedMap NavigableMap SortedSet NavigableSet EnumMap EnumSet AbstractMap Random OptionalInt OptionalLong OptionalDouble ConcurrentModificationException EmptyStackException',
  'java.util.concurrent': 'CancellationException CompletableFuture CompletionException ConcurrentHashMap ConcurrentMap ConcurrentSkipListMap CountDownLatch CopyOnWriteArrayList CyclicBarrier Callable ExecutionException Executor ExecutorService Executors Future RejectedExecutionException Semaphore ThreadLocalRandom TimeUnit TimeoutException',
  'java.util.concurrent.atomic': 'AtomicLong AtomicInteger AtomicBoolean AtomicReference LongAdder',
  'java.util.concurrent.locks': 'Lock ReadWriteLock ReentrantLock ReentrantReadWriteLock',
  'java.util.function': 'Function BiFunction Supplier Consumer BiConsumer Predicate BiPredicate UnaryOperator BinaryOperator BooleanSupplier IntSupplier LongSupplier DoubleSupplier IntPredicate IntFunction IntUnaryOperator IntBinaryOperator IntConsumer LongFunction LongUnaryOperator LongBinaryOperator DoubleUnaryOperator DoubleBinaryOperator DoubleFunction ToIntFunction ToLongFunction ToDoubleFunction ToIntBiFunction ToLongBiFunction ToDoubleBiFunction IntToLongFunction IntToDoubleFunction ObjIntConsumer',
  'java.util.stream': 'Stream IntStream LongStream DoubleStream Collectors',
  'javax.crypto': 'Mac SecretKey',
  'javax.crypto.spec': 'SecretKeySpec',
  'jakarta.annotation': 'PostConstruct PreDestroy',
  'jakarta.persistence': 'Entity Table Id GeneratedValue GenerationType Column Enumerated EnumType ManyToOne OneToOne OneToMany JoinColumn FetchType CascadeType Version Transient EntityNotFoundException LockModeType',
  'jakarta.validation': 'Valid Constraint ConstraintValidator ConstraintValidatorContext ConstraintDefinitionException ConstraintDeclarationException UnexpectedTypeException ValidationException',
  'jakarta.validation.constraints': 'NotNull NotBlank NotEmpty Min Max Positive PositiveOrZero Negative NegativeOrZero DecimalMin DecimalMax Size Email Pattern Future FutureOrPresent Past PastOrPresent AssertTrue AssertFalse',
  'com.fasterxml.jackson.annotation': 'JsonAlias JsonIgnore JsonProperty',
  'jakarta.servlet': 'DispatcherType Filter FilterChain ServletException ServletRequest ServletResponse',
  'jakarta.servlet.http': 'Cookie HttpServletRequest HttpServletResponse',
  'org.apache.kafka.clients.admin': 'NewTopic',
  'org.apache.kafka.clients.consumer': 'ConsumerRecord',
  'org.apache.kafka.clients.producer': 'ProducerRecord RecordMetadata',
  'org.apache.kafka.common': 'TopicPartition',
  'org.apache.kafka.common.errors': 'SerializationException',
  'org.apache.kafka.common.header.internals': 'RecordHeader RecordHeaders',
  'org.apache.kafka.common.serialization': 'StringSerializer StringDeserializer ByteArraySerializer',
  'org.springframework.boot.kafka.autoconfigure': 'DefaultKafkaProducerFactoryCustomizer DefaultKafkaConsumerFactoryCustomizer',
  'org.junit.jupiter.api': 'Test BeforeEach AfterEach BeforeAll AfterAll DisplayName Disabled Nested Tag RepeatedTest RepetitionInfo TestInfo Timeout Assertions',
  'org.junit.jupiter.api.io': 'TempDir',
  'org.junit.jupiter.api.extension': 'ExtendWith ParameterResolutionException',
  'org.junit.jupiter.params': 'ParameterizedTest',
  'org.junit.jupiter.params.provider': 'ValueSource CsvSource NullSource EmptySource NullAndEmptySource EnumSource MethodSource Arguments',
  'org.junit.platform.commons': 'JUnitException',
  'org.opentest4j': 'AssertionFailedError MultipleFailuresError',
  'org.assertj.core.error': 'AssertJMultipleFailuresError',
  'org.json': 'JSONException',
  'org.mockito': 'Mock Spy Captor InjectMocks Mockito ArgumentMatchers ArgumentCaptor InOrder MockitoAnnotations',
  'org.mockito.exceptions.base': 'MockitoException MockitoAssertionError',
  'org.mockito.exceptions.misusing': 'NotAMockException NullInsteadOfMockException MissingMethodInvocationException InvalidUseOfMatchersException UnfinishedStubbingException UnfinishedVerificationException WrongTypeOfReturnValue CannotStubVoidMethodWithReturnValue UnnecessaryStubbingException PotentialStubbingProblem',
  'org.mockito.exceptions.verification': 'WantedButNotInvoked NeverWantedButInvoked TooManyActualInvocations TooFewActualInvocations MoreThanAllowedActualInvocations NoInteractionsWanted VerificationInOrderFailure ArgumentsAreDifferent',
  'org.mockito.invocation': 'InvocationOnMock',
  'org.mockito.junit.jupiter': 'MockitoExtension',
  'org.mockito.quality': 'Strictness',
  'org.mockito.stubbing': 'OngoingStubbing',
  'org.aspectj.lang': 'JoinPoint ProceedingJoinPoint',
  'org.aspectj.lang.annotation': 'Aspect Around Before After AfterReturning AfterThrowing Pointcut',
  'io.micrometer.core.instrument': 'Counter DistributionSummary Gauge MeterRegistry Tags Timer',
  'io.micrometer.core.instrument.search': 'MeterNotFoundException',
  'io.micrometer.core.instrument.simple': 'SimpleMeterRegistry',
  'org.slf4j': 'Logger LoggerFactory MDC',
  'org.springframework.beans': 'BeansException',
  'org.springframework.beans.factory': 'ObjectProvider NoSuchBeanDefinitionException NoUniqueBeanDefinitionException UnsatisfiedDependencyException',
  'org.springframework.beans.factory.annotation': 'Autowired Qualifier Value',
  'org.springframework.boot': 'CommandLineRunner SpringApplication',
  'org.springframework.boot.autoconfigure': 'SpringBootApplication',
  'org.springframework.boot.context.properties': 'ConfigurationProperties ConfigurationPropertiesScan EnableConfigurationProperties',
  'org.springframework.boot.context.properties.bind': 'DefaultValue',
  'org.springframework.boot.builder': 'SpringApplicationBuilder',
  'org.springframework.boot.data.jpa.test.autoconfigure': 'DataJpaTest',
  'org.springframework.boot.health.contributor': 'AbstractHealthIndicator Health HealthIndicator Status',
  'org.springframework.boot.jpa.test.autoconfigure': 'TestEntityManager',
  'org.springframework.boot.test.context': 'SpringBootTest TestConfiguration',
  'org.springframework.boot.test.context.SpringBootTest': 'WebEnvironment',
  'org.springframework.boot.test.web.server': 'LocalServerPort',
  'org.springframework.boot.webmvc.test.autoconfigure': 'AutoConfigureMockMvc WebMvcTest',
  'org.springframework.mock.web': 'MockHttpServletResponse',
  'org.springframework.security.test.context.support': 'WithAnonymousUser WithMockUser',
  'org.springframework.security.test.web.servlet.request': 'SecurityMockMvcRequestPostProcessors',
  'org.springframework.test.annotation': 'DirtiesContext',
  'org.springframework.test.context': 'ActiveProfiles DynamicPropertyRegistry DynamicPropertySource TestPropertySource',
  'org.springframework.test.context.bean.override.mockito': 'MockitoBean MockitoSpyBean',
  'org.springframework.test.web.servlet': 'MockMvc MvcResult ResultActions ResultMatcher',
  'org.springframework.test.web.servlet.request': 'MockHttpServletRequestBuilder MockMvcRequestBuilders',
  'org.springframework.test.web.servlet.result': 'MockMvcResultHandlers MockMvcResultMatchers',
  'org.springframework.test.annotation.DirtiesContext': 'ClassMode',
  'org.springframework.test.web.servlet.client': 'RestTestClient',
  'com.github.benmanes.caffeine.cache': 'Caffeine',
  'org.springframework.aop.interceptor': 'AsyncUncaughtExceptionHandler',
  'org.springframework.boot.context.event': 'ApplicationReadyEvent ApplicationStartedEvent',
  'org.springframework.cache': 'Cache CacheManager',
  'org.springframework.cache.annotation': 'EnableCaching Cacheable CacheEvict CachePut CacheConfig Caching',
  'org.springframework.cache.caffeine': 'CaffeineCacheManager',
  'org.springframework.cache.concurrent': 'ConcurrentMapCacheManager',
  'org.springframework.context': 'ApplicationContext ApplicationEvent ApplicationEventPublisher ApplicationListener ConfigurableApplicationContext',
  'org.springframework.context.event': 'ContextClosedEvent ContextRefreshedEvent EventListener',
  'org.springframework.core.retry': 'RetryException RetryPolicy RetryTemplate',
  'org.springframework.web.context.request.async': 'AsyncRequestNotUsableException', 'org.springframework.web.servlet.mvc.method.annotation': 'SseEmitter SseEventBuilder',
  'org.springframework.core.task': 'AsyncTaskExecutor SimpleAsyncTaskExecutor TaskDecorator TaskExecutor TaskRejectedException',
  'org.springframework.expression.spel': 'SpelEvaluationException SpelParseException',
  'org.springframework.resilience': 'InvocationRejectedException',
  'org.springframework.resilience.annotation': 'ConcurrencyLimit EnableResilientMethods Retryable',
  'org.springframework.context.annotation': 'Bean Configuration Import Primary Profile Scope Lazy',
  'org.springframework.core.annotation': 'Order',
  'org.springframework.core.env': 'Environment',
  'org.springframework.dao': 'DataAccessException DataAccessResourceFailureException DataIntegrityViolationException EmptyResultDataAccessException IncorrectResultSizeDataAccessException InvalidDataAccessApiUsageException InvalidDataAccessResourceUsageException CannotAcquireLockException ConcurrencyFailureException OptimisticLockingFailureException PessimisticLockingFailureException QueryTimeoutException',
  'org.springframework.data.redis': 'RedisConnectionFailureException RedisSystemException',
  'org.springframework.data.redis.core': 'StringRedisTemplate ValueOperations HashOperations ListOperations SetOperations ZSetOperations DefaultTypedTuple',
  'org.springframework.data.redis.core.ZSetOperations': 'TypedTuple',
  'org.springframework.data.domain': 'Page Pageable PageRequest Sort Slice',
  'org.springframework.data.core': 'PropertyReferenceException',
  'org.springframework.data.jpa.repository': 'JpaRepository Modifying Query EntityGraph',
  'org.hibernate': 'LazyInitializationException',
  'org.hibernate.exception': 'JDBCConnectionException',
  'java.sql': 'SQLException SQLTransientConnectionException',
  'org.springframework.orm.jpa': 'JpaSystemException',
  'org.springframework.data.repository': 'CrudRepository ListCrudRepository',
  'org.springframework.data.repository.query': 'Param',
  'org.springframework.http': 'ResponseEntity HttpStatus HttpStatusCode HttpHeaders HttpMethod HttpRequest MediaType ProblemDetail',
  'org.springframework.http.client': 'JdkClientHttpRequestFactory SimpleClientHttpRequestFactory ClientHttpRequestInterceptor ClientHttpRequestExecution ClientHttpResponse',
  'org.springframework.boot.restclient': 'RestClientCustomizer',
  'org.springframework.web.accept': 'ApiVersionDeprecationHandler StandardApiVersionDeprecationHandler MissingApiVersionException InvalidApiVersionException NotAcceptableApiVersionException',
  'org.springframework.web.client.support': 'RestClientAdapter RestClientHttpServiceGroupConfigurer',
  'org.springframework.web.service.annotation': 'HttpExchange GetExchange PostExchange PutExchange PatchExchange DeleteExchange',
  'org.springframework.web.service.invoker': 'HttpServiceProxyFactory',
  'org.springframework.web.service.registry': 'ImportHttpServices',
  'org.springframework.web.servlet.resource': 'NoResourceFoundException',
  'org.springframework.http.converter': 'HttpMessageNotReadableException HttpMessageNotWritableException',
  'org.springframework.kafka': 'KafkaException',
  'org.springframework.kafka.annotation': 'KafkaListener RetryableTopic BackOff DltHandler',
  'org.springframework.kafka.config': 'TopicBuilder',
  'org.springframework.kafka.core': 'KafkaTemplate KafkaOperations DefaultKafkaProducerFactory DefaultKafkaConsumerFactory',
  'org.springframework.kafka.core.KafkaAdmin': 'NewTopics',
  'org.springframework.kafka.listener': 'DefaultErrorHandler CommonErrorHandler DeadLetterPublishingRecoverer ConsumerRecordRecoverer RetryListener ListenerExecutionFailedException BatchListenerFailedException',
  'org.springframework.kafka.retrytopic': 'TopicSuffixingStrategy SameIntervalTopicReuseStrategy DltStrategy',
  'org.springframework.kafka.support': 'KafkaHeaders SendResult Acknowledgment ExponentialBackOffWithMaxRetries',
  'org.springframework.kafka.support.converter': 'RecordMessageConverter StringJacksonJsonMessageConverter ConversionException',
  'org.springframework.kafka.support.serializer': 'JacksonJsonSerializer DelegatingByTypeSerializer DeserializationException',
  'org.springframework.util.backoff': 'FixedBackOff ExponentialBackOff',
  'org.springframework.messaging': 'Message MessageHeaders MessageHandlingException',
  'org.springframework.messaging.converter': 'MessageConversionException',
  'org.springframework.messaging.handler.annotation': 'Header Headers Payload',
  'org.springframework.messaging.support': 'MessageBuilder',
  'org.springframework.core': 'ParameterizedTypeReference Ordered',
  'org.springframework.orm': 'ObjectOptimisticLockingFailureException',
  'org.springframework.scheduling.annotation': 'Async AsyncConfigurer EnableAsync EnableScheduling Scheduled',
  'org.springframework.scheduling.concurrent': 'ThreadPoolTaskExecutor',
  'org.springframework.scheduling.support': 'CronExpression',
  'org.springframework.transaction.event': 'TransactionPhase TransactionalEventListener',
  'org.springframework.security.access': 'AccessDeniedException',
  'org.springframework.security.access.prepost': 'PreAuthorize PostAuthorize',
  'org.springframework.security.authentication': 'AuthenticationManager UsernamePasswordAuthenticationToken AnonymousAuthenticationToken BadCredentialsException AccountStatusException LockedException DisabledException AuthenticationCredentialsNotFoundException InsufficientAuthenticationException AuthenticationServiceException InternalAuthenticationServiceException ProviderNotFoundException',
  'org.springframework.security.authorization': 'AuthorizationDeniedException',
  'org.springframework.security.config.annotation.authentication.configuration': 'AuthenticationConfiguration',
  'org.springframework.security.config.annotation.method.configuration': 'EnableMethodSecurity',
  'org.springframework.security.core.annotation': 'AuthenticationPrincipal',
  'org.springframework.security.core.context': 'SecurityContext SecurityContextHolder',
  'org.springframework.security.oauth2.core': 'OAuth2AuthenticationException',
  'org.springframework.security.oauth2.jose.jws': 'MacAlgorithm',
  'org.springframework.security.oauth2.jwt': 'Jwt JwtEncoder JwtDecoder NimbusJwtEncoder NimbusJwtDecoder JwtClaimsSet JwtEncoderParameters JwsHeader JwtException BadJwtException JwtValidationException JwtEncodingException',
  'org.springframework.security.oauth2.server.resource': 'InvalidBearerTokenException',
  'org.springframework.security.oauth2.server.resource.authentication': 'JwtAuthenticationConverter JwtGrantedAuthoritiesConverter JwtAuthenticationToken',
  'org.springframework.security.web.access': 'AccessDeniedHandler',
  'org.springframework.security.web.access.intercept': 'AuthorizationFilter',
  'org.springframework.security.web.authentication': 'UsernamePasswordAuthenticationFilter AnonymousAuthenticationFilter HttpStatusEntryPoint LoginUrlAuthenticationEntryPoint AuthenticationSuccessHandler AuthenticationFailureHandler',
  'org.springframework.security.web.authentication.logout': 'LogoutFilter LogoutSuccessHandler HttpStatusReturningLogoutSuccessHandler',
  'org.springframework.security.web.authentication.www': 'BasicAuthenticationFilter',
  'org.springframework.security.web.csrf': 'CsrfException MissingCsrfTokenException InvalidCsrfTokenException',
  'org.springframework.web.cors': 'CorsConfiguration CorsConfigurationSource UrlBasedCorsConfigurationSource',
  'java.nio': 'ByteBuffer BufferOverflowException BufferUnderflowException',
  'tools.jackson.core': 'JacksonException',
  'tools.jackson.core.exc': 'StreamReadException',
  'tools.jackson.databind': 'ObjectMapper DatabindException',
  'tools.jackson.databind.json': 'JsonMapper',
  'org.springframework.security.config': 'Customizer',
  'org.springframework.security.config.annotation.web.builders': 'HttpSecurity',
  'org.springframework.security.config.annotation.web.configuration': 'EnableWebSecurity',
  'org.springframework.security.config.annotation.web.configurers': 'AbstractHttpConfigurer',
  'org.springframework.security.config.http': 'SessionCreationPolicy',
  'org.springframework.security.core': 'Authentication AuthenticationException GrantedAuthority',
  'org.springframework.security.core.authority': 'SimpleGrantedAuthority',
  'org.springframework.security.core.userdetails': 'User UserDetails UserDetailsService UsernameNotFoundException',
  'org.springframework.security.crypto.bcrypt': 'BCryptPasswordEncoder',
  'org.springframework.security.crypto.factory': 'PasswordEncoderFactories',
  'org.springframework.security.crypto.password': 'PasswordEncoder',
  'org.springframework.security.provisioning': 'InMemoryUserDetailsManager',
  'org.springframework.security.web': 'AuthenticationEntryPoint SecurityFilterChain',
  'org.springframework.stereotype': 'Component Service Repository Controller',
  'org.springframework.transaction': 'UnexpectedRollbackException CannotCreateTransactionException IllegalTransactionStateException NestedTransactionNotSupportedException TransactionException TransactionStatus',
  'org.springframework.transaction.annotation': 'Transactional Propagation Isolation',
  'org.springframework.transaction.support': 'TransactionTemplate',
  'org.springframework.validation': 'FieldError ObjectError BindingResult',
  'org.springframework.validation.annotation': 'Validated',
  'org.springframework.web': 'HttpRequestMethodNotSupportedException HttpMediaTypeNotSupportedException',
  'org.springframework.web.bind': 'MethodArgumentNotValidException MissingServletRequestParameterException',
  'org.springframework.web.bind.annotation': 'RestController RestControllerAdvice ControllerAdvice RequestMapping GetMapping PostMapping PutMapping PatchMapping DeleteMapping PathVariable RequestParam RequestBody RequestHeader ResponseStatus ResponseBody ExceptionHandler CrossOrigin',
  'org.springframework.web.client': 'RestClient ApiVersionInserter RestClientException ResourceAccessException UnknownContentTypeException RestClientResponseException HttpStatusCodeException HttpClientErrorException HttpServerErrorException',
  'org.springframework.web.filter': 'OncePerRequestFilter',
  'org.springframework.web.method.annotation': 'MethodArgumentTypeMismatchException HandlerMethodValidationException',
  'org.springframework.web.server': 'ResponseStatusException',
}
const HOME_OF = Object.fromEntries(Object.entries(PACKAGES).flatMap(([home, names]) => names.split(' ').map(n => [n, `${home}.${n}`])))
/** Where the calls come from that a test may write without a class in front of them. */
const CALLS = {
  'org.assertj.core.api.Assertions': THAT_CALLS, 'org.junit.jupiter.api.Assertions': ASSERTIONS, 'org.mockito.ArgumentMatchers': MATCHERS, 'org.mockito.Mockito': MOCK_CALLS.filter(c => !MATCHERS.includes(c)),
  'org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors': WITH,
  'org.springframework.test.web.servlet.request.MockMvcRequestBuilders': SENDS, 'org.springframework.test.web.servlet.result.MockMvcResultHandlers': ['print'], 'org.springframework.test.web.servlet.result.MockMvcResultMatchers': LOOKS,
}
const FROM = new Map(Object.entries(CALLS).flatMap(([home, names]) => names.map(n => [n, home])))
/** Such calls in a test, without the ones to methods of its own. */
function borrowed(plain) {
  const called = [...new Set([...plain.matchAll(/(?<![.\w@])([a-z]\w*)(?=\s*\()/g)].map(m => m[1]))].filter(n => FROM.has(n))
  const isOwn = n => new RegExp(`(?<=[\\w>\\]])(?<!->|\\b(?:return|else|throw|new|yield))\\s+${n}\\s*\\(`).test(plain)
  return called.filter(n => !isOwn(n)).map(n => `static ${FROM.get(n)}.${n}`)
}
const isTestFile = (name, plain) => /@(Parameterized|Repeated)?Test\b/.test(plain) || /Tests?\.java$/.test(name)

/** application-prod.properties stays a file of its own, because it's only read where the profile prod is active. */
export const FOR_PROFILE = /(?:^|\/)application-([\w-]+)\.properties$/
/** Do these files have a class of their own that starts the app? */
export const hasMain = text => /@SpringBootApplication\b/.test(words(text))

/** The code without its texts and comments, so that a word in a message doesn't count. */
const words = text => bare(text).replace(/"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])+'/g, '""')
export const declared = text => [...words(text).matchAll(/\b(?:class|interface|record|enum)\s+([A-Z]\w*)/g)].map(m => m[1])

/** Adds the package and the imports, and leaves the rest as the learner wrote it. */
export function javaFile(name, text, own, home) {
  const body = text.replace(/^\s*package .*;\s*$/m, '').replace(/^\s*import .*;[ \t]*\n?/gm, '').trim()
  const plain = words(body)
  const used = new Set([...plain.matchAll(/(?<![.\w])[A-Z]\w*/g)].map(m => m[0]).filter(n => HOME_OF[n] && !own.has(n)).map(n => HOME_OF[n]))
  // Two kinds of Payload: one belongs to rules of your own, the other to messages.
  if (/\? extends Payload\b/.test(plain) && used.delete(HOME_OF.Payload)) used.add('jakarta.validation.Payload')
  // And two kinds of Future: a rule for dates, and what a thread will bring back.
  if (/\bFuture</.test(plain) && used.delete(HOME_OF.Future)) used.add('java.util.concurrent.Future')
  // And two kinds of Lock: one for threads, and one for rows.
  if (/@Lock\b/.test(plain) && used.add('org.springframework.data.jpa.repository.Lock') && !/(?<!@)\bLock\b/.test(plain)) used.delete(HOME_OF.Lock)
  // Their own imports stay, unless they name a file of this project. They also decide between two classes with the same name.
  for (const [, fixed = '', path] of text.matchAll(/^\s*import (static )?([\w.*]+);/gm)) if (/^(java|jakarta|org|com)\./.test(path) && !Object.values(HOME_OF).includes(path) && !path.endsWith('*')) {
    if (!fixed) used.delete(HOME_OF[path.split('.').pop()])
    used.add(fixed + path)
  }
  if (isTestFile(name, plain)) for (const call of borrowed(plain)) used.add(call)
  const [fixed, normal] = [true, false].map(is => [...used].filter(i => i.startsWith('static ') === is).sort().map(i => `import ${i};`))
  const imports = [...normal, ...(fixed.length ? ['', ...fixed] : [])]
  // Java wants a public type to be in a file of its own name.
  const main = name.replace(/\.java$/, '').split('/').pop()
  const visible = body.replace(/^public (?=(?:final |abstract |sealed )*(?:class|interface|record|enum)\s+(\w+))/gm, (all, type) => (type === main ? all : ''))
  return `package ${home};\n\n${imports.length ? `${imports.join('\n').trim()}\n\n` : ''}${visible}\n`
}

const starter = (id, scope) => `    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-${id}</artifactId>${scope ? `\n      <scope>${scope}</scope>` : ''}
    </dependency>`

export const PARENT = `  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>${SPRING_BOOT}</version>
  </parent>`

/** What a pom.xml has to name, for the code in `all`. */
export const dependencies = (all, postgres, scripts = false) => [
  starter('webmvc'),
  /\bRestClient\.Builder\b|springframework\.boot\.restclient|web\.service\.registry/.test(all) && starter('restclient'),
  /jakarta\.validation/.test(all) && starter('validation'),
  /jakarta\.persistence|springframework\.data\.(?!redis)/.test(all) && `${starter('data-jpa')}
    <dependency>
      <groupId>com.h2database</groupId>
      <artifactId>h2</artifactId>
      <scope>runtime</scope>
    </dependency>${postgres ? `
    <dependency>
      <groupId>org.postgresql</groupId>
      <artifactId>postgresql</artifactId>
      <scope>runtime</scope>
    </dependency>` : ''}`,
  /micrometer|boot\.health/.test(all) && starter('actuator'),
  /micrometer/.test(all) && `    <dependency>
      <groupId>io.micrometer</groupId>
      <artifactId>micrometer-registry-prometheus</artifactId>
      <scope>runtime</scope>
    </dependency>`,
  scripts && starter('flyway'),
  /org\.aspectj/.test(all) && starter('aspectj'),
  /springframework\.security/.test(all) && starter('security'),
  /springframework\.security\.oauth2/.test(all) && starter('security-oauth2-resource-server'),
  /springframework\.data\.redis/.test(all) && starter('data-redis'),
  /springframework\.cache/.test(all) && starter('cache'),
  /benmanes\.caffeine|cache\.caffeine/.test(all) && `    <dependency>
      <groupId>com.github.ben-manes.caffeine</groupId>
      <artifactId>caffeine</artifactId>
    </dependency>`,
  /springframework\.kafka/.test(all) && starter('kafka'),
  starter('test', 'test'),
  /springframework\.boot\.webmvc\.test/.test(all) && starter('webmvc-test', 'test'),
  /springframework\.boot\.(data\.)?jpa\.test/.test(all) && starter('data-jpa-test', 'test'),
  /springframework\.security\.test/.test(all) && starter('security-test', 'test'),
  /springframework\.kafka\.test/.test(all) && starter('kafka-test', 'test'),
  /apache\.kafka/.test(all) && !/springframework\.kafka/.test(all) && `    <dependency>
      <groupId>org.apache.kafka</groupId>
      <artifactId>kafka-clients</artifactId>
      <scope>test</scope>
    </dependency>`,
].filter(Boolean).join('\n')

function pom(all, { repo, about }, postgres, scripts) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
${PARENT}

  <groupId>com.example</groupId>
  <artifactId>${repo}</artifactId>
  <version>1.0.0</version>
  <description>${about.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</description>

  <properties>
    <java.version>21</java.version>
  </properties>

  <dependencies>
${dependencies(all, postgres, scripts)}
  </dependencies>

  <build>
    <plugins>
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>
      </plugin>
    </plugins>
  </build>
</project>
`
}

export const APPLICATION = home => `package ${home};

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class Application {
  public static void main(String[] args) {
    SpringApplication.run(Application.class, args);
  }
}
`
/** At home, a setting may have another value than in the browser. It takes the place of the first one, below its comment. */
const once = texts => {
  const keyOf = line => /^\s*([\w.[\]-]+)\s*=/.exec(line)?.[1]
  const lines = texts.flatMap((text, i) => text.split('\n').map(line => ({ line, key: keyOf(line), i })))
  const first = new Map()
  return texts.map((_, i) => lines.filter(l => l.i === i).filter(l => {
    const before = l.key && first.get(l.key)
    if (before && before.i !== i) { before.line = l.line; return false }
    if (l.key) first.set(l.key, l)
    return true
  })).map(kept => kept.map(l => l.line).join('\n'))
}

const STARTS = (home, kafka) => `package ${home};

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
${kafka ? 'import org.springframework.kafka.test.context.EmbeddedKafka;\n' : ''}
/** Starts the whole app once. If a setting or a bean is missing, this fails. */
@SpringBootTest
${kafka ? '@EmbeddedKafka(bootstrapServersProperty = "spring.kafka.bootstrap-servers")\n' : ''}class ApplicationTest {

  @Test
  void theAppStarts() {}
}
`
const DATABASE = `
# The data lives in memory, and is gone when the app stops. To keep it in a file,
# remove the # from the next two lines. The Seed classes then have to look first
# whether their data is already there.
# spring.datasource.url=jdbc:h2:file:./data/office
# spring.jpa.hibernate.ddl-auto=update
`

const ALONE = `
# On its own, this service keeps its data in memory. compose.yaml gives it a real database.
`

/** Every class with the annotations above it. */
const HEAD = /((?:@\w+(?:\([^)]*\))?\s*)+)(?:(?:public|final)\s+)*class\s/g
export function routes(files) {
  const path = args => /"([^"]*)"/.exec(args ?? '')?.[1] ?? ''
  return Object.values(files).flatMap(text => {
    const plain = bare(text)
    const controllers = [...plain.matchAll(HEAD)].filter(m => /@(RestController|Controller|RequestMapping)\b/.test(m[1])).map(m => ({ at: m.index, end: m.index + m[0].length, base: path(/@RequestMapping\(([^)]*)\)/.exec(m[1])?.[1]) }))
    const isOfClass = at => controllers.some(c => c.at <= at && at < c.end)
    return [...plain.matchAll(/@(Get|Post|Put|Patch|Delete|Request)Mapping(?:\(([^)]*)\))?/g)].filter(m => m[1] !== 'Request' || !isOfClass(m.index))
      .map(({ index, 1: verb, 2: args }) => address(verb === 'Request' ? 'ANY' : verb.toUpperCase(), (controllers.findLast(c => c.at < index)?.base ?? '') + path(args)))
  })
}

/**
 * Everything that Maven needs, without a README.
 * @param all the files, by name. @param service true if it's one of several, which get their database from a compose file.
 */
export function springFiles({ all, project, page, home, service }) {
  const scripts = Object.entries(all).filter(([name]) => name.endsWith('.sql'))
  const java = Object.fromEntries(Object.entries(all).filter(([name, text]) => name.endsWith('.java') && text.trim()))
  const own = new Set(Object.values(java).flatMap(declared))
  const out = {}
  for (const [name, text] of Object.entries(java)) {
    const isTest = isTestFile(name, bare(text))
    out[`src/${isTest ? 'test' : 'main'}/java/${home}/${name.split('/').pop()}`] = javaFile(name, text, own, home)
  }
  const written = Object.values(out).join('\n')
  if (!own.has('Application') && !hasMain(written)) out[`src/main/java/${home}/Application.java`] = APPLICATION(home)
  if (!own.has('ApplicationTest') && !(service && /@SpringBootTest\b/.test(written))) out[`src/test/java/${home}/ApplicationTest.java`] = STARTS(home, /springframework\.kafka/.test(written))
  const redis = /springframework\.data\.redis/.test(written)
  const settings = [
    ...once(Object.entries(all).filter(([name]) => name.endsWith('.properties') && !FOR_PROFILE.test(name)).map(([, text]) => text.trim())),
    redis && SETTINGS,
    // With Redis in the project, @Cacheable would use it as well.
    redis && /springframework\.cache/.test(written) && 'spring.cache.type=simple',
  ].filter(Boolean).join('\n')
  const stored = /jakarta\.persistence/.test(written)
  if (settings || stored) out['src/main/resources/application.properties'] = `${settings}\n${stored && !/spring\.datasource/.test(settings) ? (service ? ALONE : DATABASE) : ''}`.trimStart()
  for (const [name, text] of Object.entries(all).filter(([name]) => FOR_PROFILE.test(name))) out[`src/main/resources/${name.split('/').pop()}`] = `${text.trim()}\n`
  if (all.Dockerfile?.trim()) Object.assign(out, { Dockerfile: `${all.Dockerfile.trim()}\n`, '.dockerignore': 'target/\n.git/\n' })
  for (const [name, text] of Object.entries(all).filter(([name]) => name.endsWith('.yaml'))) out[name] = `${text.trim()}\n`
  if (page) out['src/main/resources/static/index.html'] = page
  for (const [name, text] of scripts) out[`src/main/resources/db/migration/${name.split('/').pop()}`] = `${text.trimEnd()}\n`
  const postgres = service || Object.values(out).some(text => text.includes('jdbc:postgresql:'))
  return { files: { 'pom.xml': pom(Object.values(out).join('\n'), project, postgres, scripts.length > 0), ...out }, java, settings, redis }
}

/**
 * @param files the learner's files. @param given what came with the build.
 * @param page the web page of the app, if it has one. @param more further parts of the README.
 * @param home the name of the Java package. Keep it for the courses that have one: all files would move.
 */
export function springProject({ files, given, project, stage, site, page, more, home = 'ticketoffice' }) {
  const { files: out, java, settings, redis } = springFiles({ all: { ...Object.fromEntries(given.map(g => [g.name, g.code])), ...files }, project, page, home })
  const variables = [...settings.matchAll(/\$\{([A-Z][A-Z0-9_]*):?([^}]*)\}/g)]
  const api = routes(java)
  const open = api.find(r => r.verb === 'GET' && !r.path.includes('{'))
  return {
    'README.md': readme({
      project, stage, site,
      run: [redis ? 'You need Java 21, [Maven](https://maven.apache.org) and a Redis. If you have Docker, `docker compose up -d` starts one.' : 'You need Java 21 and [Maven](https://maven.apache.org).', code('mvn spring-boot:run'), page ? 'Then open http://localhost:8080 in your browser.' : `The app then listens on http://localhost:8080${open ? `. Try http://localhost:8080${open.path}` : ''}`],
      settings: variables.map(([, name, otherwise]) => [name, otherwise]),
      test: 'mvn test',
      api, more,
    }),
    '.gitignore': 'target/\ndata/\n.env\n.idea/\n.vscode/\n',
    ...(redis && { 'compose.yaml': withRedis() }),
    ...out,
  }
}
