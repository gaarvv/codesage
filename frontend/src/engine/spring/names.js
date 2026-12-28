// Which Spring names this version knows.
import { TIME_TYPES } from '../java/time.js'
import { DATA_TYPES, REPOSITORIES } from './data.js'
import { ASSERTIONS } from './junit.js'
import { KAFKA_TYPES } from './kafka.js'
import { REDIS_TYPES } from './redis.js'
import { REST_TYPES } from './rest.js'
import { SECURITY_TYPES } from './security.js'

export const STATUS = {
  OK: 200, CREATED: 201, ACCEPTED: 202, NO_CONTENT: 204, MOVED_PERMANENTLY: 301, FOUND: 302, SEE_OTHER: 303, NOT_MODIFIED: 304, TEMPORARY_REDIRECT: 307, PERMANENT_REDIRECT: 308, BAD_REQUEST: 400, UNAUTHORIZED: 401, PAYMENT_REQUIRED: 402, FORBIDDEN: 403, NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405, CONFLICT: 409, GONE: 410, I_AM_A_TEAPOT: 418, UNPROCESSABLE_CONTENT: 422, TOO_MANY_REQUESTS: 429, INTERNAL_SERVER_ERROR: 500, BAD_GATEWAY: 502, SERVICE_UNAVAILABLE: 503, GATEWAY_TIMEOUT: 504,
}
export const REASON = { 200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content', 301: 'Moved Permanently', 302: 'Found', 303: 'See Other', 304: 'Not Modified', 307: 'Temporary Redirect', 308: 'Permanent Redirect', 400: 'Bad Request', 401: 'Unauthorized', 402: 'Payment Required', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict', 410: 'Gone', 415: 'Unsupported Media Type', 418: 'I\'m a teapot', 422: 'Unprocessable Content', 429: 'Too Many Requests', 500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable', 504: 'Gateway Timeout' }

export const BEANS = ['Component', 'Service', 'Repository', 'RestController', 'Controller', 'Configuration', 'RestControllerAdvice', 'ControllerAdvice', 'SpringBootApplication']
export const VERBS = { GetMapping: 'GET', PostMapping: 'POST', PutMapping: 'PUT', PatchMapping: 'PATCH', DeleteMapping: 'DELETE' }

export const KNOWN = {
  annotations: new Set([
    ...BEANS, ...Object.keys(VERBS), 'RequestMapping', 'PathVariable', 'RequestParam', 'RequestBody', 'RequestHeader', 'ResponseStatus', 'ResponseBody', 'ExceptionHandler',
    'Autowired', 'Bean', 'Primary', 'Transactional', 'Valid', 'Validated', 'NotNull', 'NotBlank', 'NotEmpty', 'Min', 'Max', 'Positive', 'PositiveOrZero', 'Size', 'Email', 'Pattern',
    'Negative', 'NegativeOrZero', 'DecimalMin', 'DecimalMax', 'Future', 'FutureOrPresent', 'Past', 'PastOrPresent', 'AssertTrue', 'AssertFalse',
    'Entity', 'Table', 'Id', 'GeneratedValue', 'Column', 'Enumerated', 'ManyToOne', 'OneToOne', 'JoinColumn', 'Version', 'Transient', 'Value', 'Qualifier', 'Order', 'Query', 'Modifying', 'Param',
    'EnableWebSecurity', 'KafkaListener', 'Header', 'Payload', 'EnableCaching', 'Cacheable', 'CacheEvict', 'CachePut', 'Test', 'BeforeEach', 'DisplayName', 'JsonIgnore', 'JsonProperty', 'Override', 'FunctionalInterface', 'Deprecated', 'SuppressWarnings',
  ]),
  types: new Set([...REPOSITORIES, ...DATA_TYPES, ...SECURITY_TYPES, ...REDIS_TYPES, ...REST_TYPES, ...KAFKA_TYPES, ...TIME_TYPES, 'ResponseEntity', 'HttpStatus', 'ProblemDetail', 'URI', 'CommandLineRunner', 'GenerationType', 'EnumType', 'HttpHeaders', 'FetchType', 'Propagation', 'FieldError', 'BindingResult']),
  calls: new Set(ASSERTIONS),
}

/** What every file would import. The app says “imports are added for you”. */
export const IMPORTS = [
  'java.net.URI', 'java.time.*', 'java.util.*', 'java.util.concurrent.ConcurrentHashMap', 'java.util.concurrent.CopyOnWriteArrayList', 'java.util.concurrent.Semaphore', 'java.util.concurrent.ThreadLocalRandom', 'java.util.concurrent.atomic.*', 'java.util.concurrent.locks.*', 'java.util.function.*', 'java.util.stream.*',
  'jakarta.persistence.*', 'jakarta.validation.Valid', 'jakarta.validation.constraints.*',
  'org.slf4j.*', 'org.springframework.beans.factory.annotation.*', 'org.springframework.boot.CommandLineRunner', 'org.springframework.cache.annotation.CacheEvict', 'org.springframework.cache.annotation.CachePut', 'org.springframework.cache.annotation.Cacheable', 'org.springframework.cache.annotation.EnableCaching', 'org.springframework.context.annotation.*',
  'org.springframework.dao.*', 'org.springframework.data.domain.*', 'org.springframework.data.jpa.repository.JpaRepository', 'org.springframework.data.jpa.repository.Modifying', 'org.springframework.data.jpa.repository.Query', 'org.springframework.data.repository.CrudRepository', 'org.springframework.data.repository.ListCrudRepository', 'org.springframework.data.repository.query.Param', 'org.springframework.transaction.UnexpectedRollbackException', 'org.springframework.http.*', 'org.springframework.stereotype.*',
  'org.springframework.transaction.annotation.*', 'org.springframework.web.bind.*', 'org.springframework.web.bind.annotation.*', 'org.springframework.web.server.ResponseStatusException',
]
/** Extra imports for the files that need them, by a word they use. */
export const MORE_IMPORTS = [
  [/PasswordEncoder|SecurityFilterChain|HttpSecurity|UserDetails|Authentication\b|GrantedAuthority|SessionCreationPolicy|\bCustomizer/, ['org.springframework.security.config.Customizer', 'org.springframework.security.config.annotation.web.builders.HttpSecurity', 'org.springframework.security.config.annotation.web.configuration.EnableWebSecurity', 'org.springframework.security.config.http.SessionCreationPolicy', 'org.springframework.security.core.*', 'org.springframework.security.core.authority.SimpleGrantedAuthority', 'org.springframework.security.core.userdetails.*', 'org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder', 'org.springframework.security.crypto.password.PasswordEncoder', 'org.springframework.security.provisioning.InMemoryUserDetailsManager', 'org.springframework.security.web.SecurityFilterChain']],
  [/\b(FieldError|BindingResult)\b/, ['org.springframework.validation.*']],
  [/@Order\b/, ['org.springframework.core.annotation.Order']],
  [/\bPrincipal\b/, ['java.security.Principal']],
  [/RedisTemplate|TypedTuple|\b(Value|Hash|List|Set|ZSet)Operations\b|\bRedis\w+Exception/, ['org.springframework.data.redis.*', 'org.springframework.data.redis.core.*', 'org.springframework.data.redis.core.ZSetOperations.TypedTuple']],
  [/\bRestClient|HttpClientErrorException|HttpServerErrorException|ResourceAccessException|ParameterizedTypeReference/, ['org.springframework.core.ParameterizedTypeReference', 'org.springframework.http.client.*', 'org.springframework.web.client.*']],
  [/\bKafka(Template|Listener|Headers)\b|\bConsumerRecord\b/, ['org.apache.kafka.clients.consumer.ConsumerRecord', 'org.springframework.kafka.annotation.KafkaListener', 'org.springframework.kafka.core.KafkaTemplate', 'org.springframework.kafka.support.KafkaHeaders', 'org.springframework.messaging.handler.annotation.*']],
  [/\bRecordMessageConverter\b/, ['org.springframework.kafka.support.converter.*']],
  [/\bHttpServletRequest\b/, ['jakarta.servlet.http.HttpServletRequest']],
  [/@Test\b/, ['org.junit.jupiter.api.*', 'static org.junit.jupiter.api.Assertions.*']],
]
