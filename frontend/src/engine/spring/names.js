// Which Spring names this version knows.
export const STATUS = {
  OK: 200, CREATED: 201, ACCEPTED: 202, NO_CONTENT: 204, BAD_REQUEST: 400, UNAUTHORIZED: 401, FORBIDDEN: 403, NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405, CONFLICT: 409, GONE: 410, UNPROCESSABLE_CONTENT: 422, TOO_MANY_REQUESTS: 429, INTERNAL_SERVER_ERROR: 500, SERVICE_UNAVAILABLE: 503,
}
export const REASON = { 200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict', 410: 'Gone', 415: 'Unsupported Media Type', 422: 'Unprocessable Content', 429: 'Too Many Requests', 500: 'Internal Server Error', 503: 'Service Unavailable' }

export const BEANS = ['Component', 'Service', 'Repository', 'RestController', 'Controller', 'Configuration', 'RestControllerAdvice', 'ControllerAdvice', 'SpringBootApplication']
export const VERBS = { GetMapping: 'GET', PostMapping: 'POST', PutMapping: 'PUT', PatchMapping: 'PATCH', DeleteMapping: 'DELETE' }
export const REPOSITORIES = ['JpaRepository', 'CrudRepository', 'ListCrudRepository', 'Repository']

export const KNOWN = {
  annotations: new Set([
    ...BEANS, ...Object.keys(VERBS), 'RequestMapping', 'PathVariable', 'RequestParam', 'RequestBody', 'RequestHeader', 'ResponseStatus', 'ResponseBody', 'ExceptionHandler',
    'Autowired', 'Bean', 'Primary', 'Transactional', 'Valid', 'Validated', 'NotNull', 'NotBlank', 'NotEmpty', 'Min', 'Max', 'Positive', 'PositiveOrZero', 'Size', 'Email', 'Pattern',
    'Entity', 'Table', 'Id', 'GeneratedValue', 'Column', 'Enumerated', 'JsonIgnore', 'JsonProperty', 'Override', 'FunctionalInterface', 'Deprecated', 'SuppressWarnings',
  ]),
  types: new Set([...REPOSITORIES, 'ResponseEntity', 'HttpStatus', 'ProblemDetail', 'URI', 'CommandLineRunner', 'GenerationType', 'EnumType', 'HttpHeaders', 'Pageable', 'Sort']),
}

/** What every file would import. The app says “imports are added for you”. */
export const IMPORTS = [
  'java.net.URI', 'java.util.*', 'java.util.concurrent.*', 'java.util.concurrent.atomic.*', 'java.util.function.*', 'java.util.stream.*',
  'jakarta.persistence.*', 'jakarta.validation.Valid', 'jakarta.validation.constraints.*',
  'org.slf4j.*', 'org.springframework.beans.factory.annotation.*', 'org.springframework.boot.CommandLineRunner', 'org.springframework.context.annotation.*',
  'org.springframework.data.jpa.repository.JpaRepository', 'org.springframework.http.*', 'org.springframework.stereotype.*',
  'org.springframework.transaction.annotation.Transactional', 'org.springframework.web.bind.*', 'org.springframework.web.bind.annotation.*', 'org.springframework.web.server.ResponseStatusException',
]
