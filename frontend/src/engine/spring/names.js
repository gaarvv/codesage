// Which Spring names this version knows.
import { CRYPTO_TYPES } from '../java/crypto.js'
import { TIME_TYPES } from '../java/time.js'
import { HEALTH_TYPES } from './actuator.js'
import { ADVICE, ASPECT_TYPES } from './aspects.js'
import { CACHE_TYPES } from './caches.js'
import { CRON_TYPES } from './cron.js'
import { DATA_TYPES, REPOSITORIES } from './data.js'
import { EVENT_PRELUDE, EVENT_TYPES } from './events.js'
import { FILTER_TYPES } from './filters.js'
import { LINE_TYPES } from './lines.js'
import { INTERFACE_ANNOTATIONS, INTERFACE_PRELUDE, INTERFACE_TYPES } from './interfaces.js'
import { JSON_TYPES } from './json.js'
import { KAFKA_TYPES } from './kafka.js'
import { METRIC_TYPES } from './metrics.js'
import { REDIS_TYPES } from './redis.js'
import { REST_PRELUDE, REST_TYPES } from './rest.js'
import { VERSION_TYPES } from './versions.js'
import { RETRY_TYPES } from './retries.js'
import { RULE_TYPES } from './rules.js'
import { SECURITY_TYPES } from './security.js'
import { STAGE_PRELUDE, STAGE_TYPES } from './stage.js'
import { IN_TESTS, TEST_ANNOTATIONS, TEST_TYPES } from './tests.js'
import { TRANSACTION_TYPES } from './transactions.js'

/** Every status that Spring 7.1 knows. Of those on their way out, only the teapot is still here. */
export const STATUS = {
  CONTINUE: 100, SWITCHING_PROTOCOLS: 101, EARLY_HINTS: 103, OK: 200, CREATED: 201, ACCEPTED: 202, NON_AUTHORITATIVE_INFORMATION: 203, NO_CONTENT: 204,
  RESET_CONTENT: 205, PARTIAL_CONTENT: 206, MULTI_STATUS: 207, ALREADY_REPORTED: 208, IM_USED: 226, MULTIPLE_CHOICES: 300, MOVED_PERMANENTLY: 301,
  FOUND: 302, SEE_OTHER: 303, NOT_MODIFIED: 304, TEMPORARY_REDIRECT: 307, PERMANENT_REDIRECT: 308, BAD_REQUEST: 400, UNAUTHORIZED: 401,
  PAYMENT_REQUIRED: 402, FORBIDDEN: 403, NOT_FOUND: 404, METHOD_NOT_ALLOWED: 405, NOT_ACCEPTABLE: 406, PROXY_AUTHENTICATION_REQUIRED: 407,
  REQUEST_TIMEOUT: 408, CONFLICT: 409, GONE: 410, LENGTH_REQUIRED: 411, PRECONDITION_FAILED: 412, CONTENT_TOO_LARGE: 413, URI_TOO_LONG: 414,
  UNSUPPORTED_MEDIA_TYPE: 415, REQUESTED_RANGE_NOT_SATISFIABLE: 416, EXPECTATION_FAILED: 417, I_AM_A_TEAPOT: 418, MISDIRECTED_REQUEST: 421, UNPROCESSABLE_CONTENT: 422,
  LOCKED: 423, FAILED_DEPENDENCY: 424, TOO_EARLY: 425, UPGRADE_REQUIRED: 426, PRECONDITION_REQUIRED: 428, TOO_MANY_REQUESTS: 429,
  REQUEST_HEADER_FIELDS_TOO_LARGE: 431, UNAVAILABLE_FOR_LEGAL_REASONS: 451, INTERNAL_SERVER_ERROR: 500, NOT_IMPLEMENTED: 501, BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503, GATEWAY_TIMEOUT: 504, HTTP_VERSION_NOT_SUPPORTED: 505, VARIANT_ALSO_NEGOTIATES: 506, INSUFFICIENT_STORAGE: 507,
  LOOP_DETECTED: 508, NETWORK_AUTHENTICATION_REQUIRED: 511,
}
export const REASON = {
  100: 'Continue', 101: 'Switching Protocols', 103: 'Early Hints', 200: 'OK', 201: 'Created', 202: 'Accepted', 203: 'Non-Authoritative Information',
  204: 'No Content', 205: 'Reset Content', 206: 'Partial Content', 207: 'Multi-Status', 208: 'Already Reported', 226: 'IM Used',
  300: 'Multiple Choices', 301: 'Moved Permanently', 302: 'Found', 303: 'See Other', 304: 'Not Modified', 307: 'Temporary Redirect',
  308: 'Permanent Redirect', 400: 'Bad Request', 401: 'Unauthorized', 402: 'Payment Required', 403: 'Forbidden', 404: 'Not Found',
  405: 'Method Not Allowed', 406: 'Not Acceptable', 407: 'Proxy Authentication Required', 408: 'Request Timeout', 409: 'Conflict', 410: 'Gone',
  411: 'Length Required', 412: 'Precondition Failed', 413: 'Content Too Large', 414: 'URI Too Long', 415: 'Unsupported Media Type',
  416: 'Requested range not satisfiable', 417: 'Expectation Failed', 418: 'I\'m a teapot', 421: 'Misdirected Request', 422: 'Unprocessable Content', 423: 'Locked',
  424: 'Failed Dependency', 425: 'Too Early', 426: 'Upgrade Required', 428: 'Precondition Required', 429: 'Too Many Requests',
  431: 'Request Header Fields Too Large', 451: 'Unavailable For Legal Reasons', 500: 'Internal Server Error', 501: 'Not Implemented',
  502: 'Bad Gateway', 503: 'Service Unavailable', 504: 'Gateway Timeout', 505: 'HTTP Version not supported', 506: 'Variant Also Negotiates',
  507: 'Insufficient Storage', 508: 'Loop Detected', 511: 'Network Authentication Required',
}

export const BEANS = ['Component', 'Service', 'Repository', 'RestController', 'Controller', 'Configuration', 'RestControllerAdvice', 'ControllerAdvice', 'SpringBootApplication']
export const VERBS = { GetMapping: 'GET', PostMapping: 'POST', PutMapping: 'PUT', PatchMapping: 'PATCH', DeleteMapping: 'DELETE' }

export const KNOWN = {
  annotations: new Set([
    ...BEANS, ...Object.keys(VERBS), 'RequestMapping', 'PathVariable', 'RequestParam', 'RequestBody', 'RequestHeader', 'ResponseStatus', 'ResponseBody', 'ExceptionHandler',
    'Autowired', 'Bean', 'Primary', 'Transactional', 'Valid', 'Validated', 'NotNull', 'NotBlank', 'NotEmpty', 'Min', 'Max', 'Positive', 'PositiveOrZero', 'Size', 'Email', 'Pattern',
    'Negative', 'NegativeOrZero', 'DecimalMin', 'DecimalMax', 'Future', 'FutureOrPresent', 'Past', 'PastOrPresent', 'AssertTrue', 'AssertFalse', 'Constraint',
    'Entity', 'Table', 'Id', 'GeneratedValue', 'Column', 'Enumerated', 'ManyToOne', 'OneToOne', 'OneToMany', 'JoinColumn', 'EntityGraph', 'Version', 'Transient', 'Value', 'Qualifier', 'Order', 'Query', 'Modifying', 'Param', 'Lock',
    'EnableWebSecurity', 'EnableMethodSecurity', 'PreAuthorize', 'PostAuthorize', 'AuthenticationPrincipal', 'CrossOrigin', 'Scheduled', 'EnableScheduling', 'KafkaListener', 'RetryableTopic', 'BackOff', 'DltHandler', 'Header', 'Headers', 'Payload', 'EnableCaching', 'Cacheable', 'CacheEvict', 'CachePut', 'Caching', 'CacheConfig', 'Async', 'EnableAsync', 'EventListener', 'TransactionalEventListener', 'Retryable', 'ConcurrencyLimit', 'EnableResilientMethods', 'Profile', 'ConfigurationProperties', 'ConfigurationPropertiesScan', 'EnableConfigurationProperties', 'DefaultValue', ...TEST_ANNOTATIONS, 'JsonIgnore', 'JsonProperty', 'JsonAlias', 'PostConstruct', 'PreDestroy', 'Scope', ...INTERFACE_ANNOTATIONS, 'Aspect', 'Pointcut', ...ADVICE, 'Override', 'FunctionalInterface', 'Deprecated', 'SuppressWarnings',
  ]),
  types: new Set([...REPOSITORIES, ...DATA_TYPES, ...SECURITY_TYPES, ...REDIS_TYPES, ...REST_TYPES, ...KAFKA_TYPES, ...ASPECT_TYPES, ...FILTER_TYPES, ...LINE_TYPES, ...RULE_TYPES, ...TRANSACTION_TYPES, ...JSON_TYPES, ...TEST_TYPES, ...METRIC_TYPES, ...HEALTH_TYPES, ...CACHE_TYPES, ...CRON_TYPES, ...EVENT_TYPES, ...RETRY_TYPES, ...STAGE_TYPES, ...INTERFACE_TYPES, ...VERSION_TYPES, ...[EVENT_PRELUDE, STAGE_PRELUDE, REST_PRELUDE, INTERFACE_PRELUDE].flatMap(Object.keys), 'HealthIndicator', 'AbstractHealthIndicator', 'MDC', 'Environment', 'SpringApplication', 'Ordered', 'ObjectProvider', ...TIME_TYPES, ...CRYPTO_TYPES, 'ResponseEntity', 'HttpStatus', 'ProblemDetail', 'URI', 'CommandLineRunner', 'GenerationType', 'EnumType', 'HttpHeaders', 'FetchType', 'CascadeType', 'Propagation', 'Isolation', 'LockModeType', 'FieldError', 'BindingResult']),
  inTests: IN_TESTS,
}

/** What every file would import. The app says “imports are added for you”. */
export const IMPORTS = [
  'java.net.URI', 'java.time.*', 'java.util.*', 'java.util.concurrent.ConcurrentHashMap', 'java.util.concurrent.CopyOnWriteArrayList', 'java.util.concurrent.Semaphore', 'java.util.concurrent.ThreadLocalRandom', 'java.util.concurrent.atomic.*', 'java.util.concurrent.locks.*', 'java.util.function.*', 'java.util.stream.*',
  'jakarta.persistence.*', 'jakarta.validation.Valid', 'jakarta.validation.constraints.*',
  'org.slf4j.*', 'org.springframework.beans.factory.annotation.*', 'org.springframework.boot.CommandLineRunner', 'org.springframework.cache.annotation.CacheEvict', 'org.springframework.cache.annotation.CachePut', 'org.springframework.cache.annotation.Cacheable', 'org.springframework.cache.annotation.EnableCaching', 'org.springframework.context.annotation.*',
  'org.springframework.dao.*', 'org.springframework.data.domain.*', 'org.springframework.data.jpa.repository.EntityGraph', 'org.springframework.data.jpa.repository.JpaRepository', 'org.springframework.data.jpa.repository.Modifying', 'org.springframework.data.jpa.repository.Query', 'org.springframework.data.repository.CrudRepository', 'org.springframework.data.repository.ListCrudRepository', 'org.springframework.data.repository.query.Param', 'org.springframework.transaction.UnexpectedRollbackException', 'org.springframework.http.*', 'org.springframework.stereotype.*',
  'org.springframework.transaction.annotation.*', 'org.springframework.web.bind.*', 'org.springframework.web.bind.annotation.*', 'org.springframework.web.server.ResponseStatusException',
]
/** Extra imports for the files that need them, by a word they use. */
export const MORE_IMPORTS = [
  [/PasswordEncoder|SecurityFilterChain|HttpSecurity|UserDetails|Authentication\b|GrantedAuthority|SessionCreationPolicy|\bCustomizer/, ['org.springframework.security.config.Customizer', 'org.springframework.security.config.annotation.web.builders.HttpSecurity', 'org.springframework.security.config.annotation.web.configuration.EnableWebSecurity', 'org.springframework.security.config.http.SessionCreationPolicy', 'org.springframework.security.core.*', 'org.springframework.security.core.authority.SimpleGrantedAuthority', 'org.springframework.security.core.userdetails.*', 'org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder', 'org.springframework.security.crypto.password.PasswordEncoder', 'org.springframework.security.provisioning.InMemoryUserDetailsManager', 'org.springframework.security.web.SecurityFilterChain']],
  [/@(ConfigurationProperties|ConfigurationPropertiesScan|EnableConfigurationProperties)\b/, ['org.springframework.boot.context.properties.*']],
  [/@Validated\b/, ['org.springframework.validation.annotation.Validated']],
  [/\bIOException\b/, ['java.io.IOException']],
  [/@DefaultValue\b/, ['org.springframework.boot.context.properties.bind.DefaultValue']],
  [/\b(Counter|Timer|Gauge|DistributionSummary|MeterRegistry|Tags)\b/, ['Counter', 'Timer', 'Gauge', 'DistributionSummary', 'MeterRegistry', 'Tags'].map(n => `io.micrometer.core.instrument.${n}`)],
  [/\bSimpleMeterRegistry\b/, ['io.micrometer.core.instrument.simple.SimpleMeterRegistry']],
  [/\b(Health|HealthIndicator|AbstractHealthIndicator)\b/, ['Health', 'HealthIndicator', 'AbstractHealthIndicator', 'Status'].map(n => `org.springframework.boot.health.contributor.${n}`)],
  [/\bSpringApplication\b/, ['org.springframework.boot.SpringApplication', 'org.springframework.boot.autoconfigure.SpringBootApplication']],
  [/@ActiveProfiles\b/, ['org.springframework.test.context.ActiveProfiles']],
  [/\bEnvironment\b/, ['org.springframework.core.env.Environment']],
  [/\bPasswordEncoderFactories\b/, ['org.springframework.security.crypto.factory.PasswordEncoderFactories']],
  [/\b(DispatcherType|Cookie)\b/, ['jakarta.servlet.DispatcherType', 'jakarta.servlet.http.Cookie']],
  [/\b(AuthenticationEntryPoint|AuthenticationSuccessHandler|AuthenticationFailureHandler|LogoutSuccessHandler|AccessDeniedHandler)\b/, ['org.springframework.security.web.*', 'org.springframework.security.web.access.AccessDeniedHandler', 'org.springframework.security.web.authentication.*', 'org.springframework.security.web.authentication.logout.*']],
  [/\b(FieldError|BindingResult)\b/, ['org.springframework.validation.*']],
  [/\b(Jwt\w*|NimbusJwt\w+|JwsHeader|MacAlgorithm)\b/, ['org.springframework.security.oauth2.jwt.*', 'org.springframework.security.oauth2.jose.jws.MacAlgorithm']],
  [/\b(UrlBased)?CorsConfiguration(Source)?\b/, ['org.springframework.web.cors.*']],
  [/@(EnableMethodSecurity|PreAuthorize|PostAuthorize)\b/, ['org.springframework.security.access.prepost.*', 'org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity']],
  [/@AuthenticationPrincipal\b/, ['org.springframework.security.core.annotation.AuthenticationPrincipal']],
  [/\bSecurityContext(Holder)?\b/, ['org.springframework.security.core.context.*']],
  [/\b(AuthenticationManager|UsernamePasswordAuthenticationToken|BadCredentialsException|LockedException|DisabledException|AuthenticationCredentialsNotFoundException)\b/, ['org.springframework.security.authentication.*']],
  [/\bAuthenticationConfiguration\b/, ['org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration']],
  [/\b(AccessDeniedException|AuthorizationDeniedException)\b/, ['org.springframework.security.access.AccessDeniedException', 'org.springframework.security.authorization.AuthorizationDeniedException']],
  [/\b(UsernamePasswordAuthenticationFilter|HttpStatusEntryPoint)\b/, ['org.springframework.security.web.authentication.*']],
  [/\bBasicAuthenticationFilter\b/, ['org.springframework.security.web.authentication.www.BasicAuthenticationFilter']],
  [/\bAuthorizationFilter\b/, ['org.springframework.security.web.access.intercept.AuthorizationFilter']],
  [/@Json(Alias|Ignore|Property)\b/, ['JsonAlias', 'JsonIgnore', 'JsonProperty'].map(n => `com.fasterxml.jackson.annotation.${n}`)],
  [/\b(JsonMapper|ObjectMapper|JacksonException)\b/, ['tools.jackson.core.JacksonException', 'tools.jackson.databind.ObjectMapper', 'tools.jackson.databind.json.JsonMapper']],
  [/\bByteBuffer\b/, ['java.nio.ByteBuffer']], [/\bCRC32\b/, ['java.util.zip.CRC32']], [/\bConcurrentSkipListMap\b/, ['java.util.concurrent.ConcurrentSkipListMap']],
  [/\bLazyInitializationException\b/, ['org.hibernate.LazyInitializationException']],
  [/\bJpaSystemException\b/, ['org.springframework.orm.jpa.JpaSystemException']],
  [/\bObjectOptimisticLockingFailureException\b/, ['org.springframework.orm.ObjectOptimisticLockingFailureException']],
  [/@Lock\b/, ['org.springframework.data.jpa.repository.Lock']],
  [/\bTransaction(Template|Status)\b/, ['org.springframework.transaction.TransactionStatus', 'org.springframework.transaction.support.TransactionTemplate']],
  [/\b(CannotCreateTransaction|IllegalTransactionState|NestedTransactionNotSupported|Transaction)Exception\b/, ['org.springframework.transaction.*']],
  [/@Order\b/, ['org.springframework.core.annotation.Order']],
  [/@(Scheduled|EnableScheduling|Async|EnableAsync)\b/, ['org.springframework.scheduling.annotation.*']],
  [/@EventListener\b|\bApplication(EventPublisher|Event|Listener|Context)\b/, ['ApplicationEventPublisher', 'ApplicationEvent', 'ApplicationListener', 'ApplicationContext', 'event.EventListener'].map(n => `org.springframework.context.${n}`)],
  [/\bApplication(Ready|Started)Event\b/, ['org.springframework.boot.context.event.*']],
  [/\bContext(Closed|Refreshed)Event\b/, ['org.springframework.context.event.ContextClosedEvent', 'org.springframework.context.event.ContextRefreshedEvent']],
  [/\bAsyncUncaughtExceptionHandler\b/, ['org.springframework.aop.interceptor.AsyncUncaughtExceptionHandler']],
  [/@TransactionalEventListener\b/, ['org.springframework.transaction.event.*']],
  [/@(Retryable|ConcurrencyLimit|EnableResilientMethods)\b/, ['org.springframework.resilience.annotation.*']],
  [/\bInvocationRejectedException\b/, ['org.springframework.resilience.InvocationRejectedException']],
  [/\bRetry(Template|Policy|Exception)\b/, ['RetryTemplate', 'RetryPolicy', 'RetryException'].map(n => `org.springframework.core.retry.${n}`)],
  [/\bCacheManager\b|\bCache\b/, ['org.springframework.cache.Cache', 'org.springframework.cache.CacheManager']],
  [/\bCaffeineCacheManager\b/, ['org.springframework.cache.caffeine.CaffeineCacheManager']],
  [/\bCaffeine\b/, ['com.github.benmanes.caffeine.cache.Caffeine']],
  [/\bConcurrentMapCacheManager\b/, ['org.springframework.cache.concurrent.ConcurrentMapCacheManager']],
  [/@CacheConfig\b/, ['org.springframework.cache.annotation.CacheConfig']],
  [/\b(AsyncTaskExecutor|SimpleAsyncTaskExecutor|TaskDecorator|TaskExecutor)\b/, ['AsyncTaskExecutor', 'SimpleAsyncTaskExecutor', 'TaskDecorator', 'TaskExecutor'].map(n => `org.springframework.core.task.${n}`)],
  [/\bAsyncRequestNotUsableException\b/, ['org.springframework.web.context.request.async.AsyncRequestNotUsableException']],
  [/\bSseEmitter\b/, ['org.springframework.web.servlet.mvc.method.annotation.SseEmitter', 'java.io.IOException']],
  [/@Caching\b/, ['org.springframework.cache.annotation.Caching']],
  [/\bCronExpression\b/, ['org.springframework.scheduling.support.CronExpression']],
  [/\bTaskRejectedException\b/, ['org.springframework.core.task.TaskRejectedException']],
  [/\bThreadPoolTask(Executor|Scheduler)\b/, ['org.springframework.scheduling.concurrent.*']],
  [/\bPrincipal\b/, ['java.security.Principal']],
  [/\b(Mac|SecretKey\w*|SecureRandom|MessageDigest|StandardCharsets|\w+(Security|Algorithm|Key)Exception)\b/, ['java.nio.charset.StandardCharsets', 'java.security.*', 'javax.crypto.*', 'javax.crypto.spec.SecretKeySpec']],
  [/RedisTemplate|TypedTuple|\b(Value|Hash|List|Set|ZSet)Operations\b|\bRedis\w+Exception/, ['org.springframework.data.redis.*', 'org.springframework.data.redis.core.*', 'org.springframework.data.redis.core.ZSetOperations.TypedTuple']],
  [/\bRestClient|HttpClientErrorException|HttpServerErrorException|ResourceAccessException|ParameterizedTypeReference/, ['org.springframework.core.ParameterizedTypeReference', 'org.springframework.http.client.*', 'org.springframework.web.client.*']],
  [/\bHttpRequest\b|\bClientHttpRe(quest|sponse)\b/, ['org.springframework.http.client.*', 'java.io.IOException']],
  [/@(Http|Get|Post|Put|Patch|Delete)Exchange\b/, ['org.springframework.web.service.annotation.*']],
  [/@ImportHttpServices\b/, ['org.springframework.web.service.registry.ImportHttpServices']],
  [/\bHttpServiceProxyFactory\b/, ['org.springframework.web.client.support.RestClientAdapter', 'org.springframework.web.service.invoker.HttpServiceProxyFactory']],
  [/\bRestClientHttpServiceGroupConfigurer\b/, ['org.springframework.web.client.support.RestClientHttpServiceGroupConfigurer']],
  [/\bConnectException\b/, ['java.net.ConnectException']],
  [/\bHttpTimeoutException\b/, ['java.net.http.HttpTimeoutException']],
  [/\bHttpConnectTimeoutException\b/, ['java.net.http.HttpConnectTimeoutException']],
  [/\bRestClientCustomizer\b/, ['org.springframework.boot.restclient.RestClientCustomizer']],
  [/\bApiVersionInserter\b/, ['org.springframework.web.client.ApiVersionInserter']],
  [/\b(Standard)?ApiVersionDeprecationHandler\b/, ['org.springframework.web.accept.ApiVersionDeprecationHandler', 'org.springframework.web.accept.StandardApiVersionDeprecationHandler']],
  [/\bUriBuilder\b/, ['org.springframework.web.util.UriBuilder']],
  [/\b(NewTopic|TopicBuilder)\b/, ['org.apache.kafka.clients.admin.NewTopic', 'org.springframework.kafka.config.TopicBuilder']],
  [/\bDefaultKafka(Producer|Consumer)Factory(Customizer)?\b/, ['org.springframework.boot.kafka.autoconfigure.DefaultKafkaConsumerFactoryCustomizer', 'org.springframework.boot.kafka.autoconfigure.DefaultKafkaProducerFactoryCustomizer', 'org.springframework.kafka.core.DefaultKafkaConsumerFactory', 'org.springframework.kafka.core.DefaultKafkaProducerFactory']],
  [/\b(DelegatingByType|String|ByteArray|JacksonJson)Serializer\b/, ['org.apache.kafka.common.serialization.ByteArraySerializer', 'org.apache.kafka.common.serialization.StringSerializer', 'org.springframework.kafka.support.serializer.DelegatingByTypeSerializer', 'org.springframework.kafka.support.serializer.JacksonJsonSerializer']],
  [/\b(ProducerRecord|RecordMetadata)\b/, ['org.apache.kafka.clients.producer.ProducerRecord', 'org.apache.kafka.clients.producer.RecordMetadata']],
  [/\bTopicPartition\b/, ['org.apache.kafka.common.TopicPartition']],
  [/\bKafkaException\b/, ['org.springframework.kafka.KafkaException']],
  [/@(RetryableTopic|DltHandler)\b/, ['BackOff', 'DltHandler', 'RetryableTopic'].map(n => `org.springframework.kafka.annotation.${n}`)],
  [/\b(DefaultErrorHandler|DeadLetterPublishingRecoverer|(Batch|)Listener(Execution|)FailedException)\b/, ['BatchListenerFailedException', 'DeadLetterPublishingRecoverer', 'DefaultErrorHandler', 'ListenerExecutionFailedException'].map(n => `org.springframework.kafka.listener.${n}`)],
  [/\b(Fixed|Exponential)BackOff\b/, ['org.springframework.util.backoff.*']],
  [/\b(SendResult|Acknowledgment)\b/, ['org.springframework.kafka.support.Acknowledgment', 'org.springframework.kafka.support.SendResult']],
  [/\bMessageBuilder\b/, ['org.springframework.messaging.support.MessageBuilder']],
  [/\bKafka(Template|Listener|Headers)\b|\bConsumerRecord\b/, ['org.apache.kafka.clients.consumer.ConsumerRecord', 'org.springframework.kafka.annotation.KafkaListener', 'org.springframework.kafka.core.KafkaTemplate', 'org.springframework.kafka.support.KafkaHeaders', 'org.springframework.messaging.handler.annotation.*']],
  [/\bRecordMessageConverter\b/, ['org.springframework.kafka.support.converter.*']],
  [/\bHttpServletRequest\b/, ['jakarta.servlet.http.HttpServletRequest']],
  [/\bHttpServletResponse\b/, ['jakarta.servlet.http.HttpServletResponse']],
  [/\b(OncePerRequestFilter|FilterChain)\b/, ['jakarta.servlet.*', 'java.io.IOException']],
  [/\bOncePerRequestFilter\b/, ['org.springframework.web.filter.OncePerRequestFilter']],
  [/\bOrdered\./, ['org.springframework.core.Ordered']],
  [/\bConstraintValidator\b/, ['jakarta.validation.Constraint', 'jakarta.validation.ConstraintValidator', 'jakarta.validation.ConstraintValidatorContext', 'jakarta.validation.Payload']],
  [/\b(Constraint\w+|Validation|UnexpectedType)Exception\b/, ['jakarta.validation.*']],
  [/\bHandlerMethodValidationException\b/, ['org.springframework.web.method.annotation.HandlerMethodValidationException']],
  [/\bObjectError\b/, ['org.springframework.validation.ObjectError']],
  [/\bHttpMessageNotReadableException\b/, ['org.springframework.http.converter.HttpMessageNotReadableException']],
  [/\b(Callable|Executor\w*|\w*(Execution|Completion|Timeout)Exception|TimeUnit|CountDownLatch|CompletableFuture|Future<)/, ['java.util.concurrent.*', 'java.util.concurrent.Future']],
  [/\b\w*(Input|Output)Stream\b/, ['java.io.*', 'java.nio.charset.StandardCharsets']],
  [/\bChronoUnit\b/, ['java.time.temporal.ChronoUnit']],
  [/\bDateTimeParseException\b/, ['java.time.format.DateTimeParseException']],
  [/@(PostConstruct|PreDestroy)\b/, ['jakarta.annotation.*']],
  [/\bObjectProvider\b/, ['org.springframework.beans.factory.ObjectProvider']],
  [/@Aspect\b/, ['org.aspectj.lang.*', 'org.aspectj.lang.annotation.*']],
  [/@interface\b/, ['java.lang.annotation.Retention', 'java.lang.annotation.RetentionPolicy', 'java.lang.annotation.Target', 'java.lang.annotation.ElementType']],
  [/\b(InvocationHandler|Proxy\.|getDeclared\w+|getRecordComponents|newInstance|RecordComponent)\b/, ['java.lang.reflect.*']],
  [/\bParameter\b/, ['java.lang.reflect.Parameter']],
  [/\bAnnotation\b/, ['java.lang.annotation.Annotation']],
  [/@(Parameterized|Repeated)?Test\b/, ['org.junit.jupiter.api.*', 'static org.junit.jupiter.api.Assertions.*']],
  [/\bMediaType\b/, ['org.springframework.http.MediaType']], // JUnit has one as well
  [/@ParameterizedTest\b/, ['org.junit.jupiter.params.*', 'org.junit.jupiter.params.provider.*']],
  [/@ExtendWith\b/, ['org.junit.jupiter.api.extension.ExtendWith']],
  [/\bmock\(|@Mock\w*|\bMockito\b|\bArgumentCaptor\b/, ['org.mockito.*', 'org.mockito.junit.jupiter.MockitoExtension', 'static org.mockito.Mockito.*']],
  [/@Mockito(Spy)?Bean\b/, ['org.springframework.test.context.bean.override.mockito.*']],
  [/\bassertThat(ThrownBy|Code)?\(/, ['static org.assertj.core.api.Assertions.assertThat', 'static org.assertj.core.api.Assertions.assertThatThrownBy', 'static org.assertj.core.api.Assertions.assertThatCode', 'static org.assertj.core.api.Assertions.tuple', 'static org.assertj.core.api.Assertions.within']],
  [/@SpringBootTest\b/, ['org.springframework.boot.test.context.*']],
  [/\bMockMvc\b/, ['org.springframework.test.web.servlet.*', 'org.springframework.test.web.servlet.request.MockMvcRequestBuilders', 'static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*', 'static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*']],
  [/@(WebMvcTest|AutoConfigureMockMvc)\b/, ['org.springframework.boot.webmvc.test.autoconfigure.*']],
  [/@DataJpaTest\b/, ['org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest', 'org.springframework.boot.jpa.test.autoconfigure.TestEntityManager']],
  [/@WithMockUser\b/, ['org.springframework.security.test.context.support.WithMockUser']],
  [/\.with\((user|csrf|httpBasic)\(/, ['static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*']],
]
