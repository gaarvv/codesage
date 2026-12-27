// What a project needs at home if it uses Redis.
export const REDIS_HERE = 'redis://localhost:6379'
const SERVICE = `  redis:
    image: redis:8
    ports:
      - "127.0.0.1:6379:6379"
`
/** Puts a Redis next to what’s in a compose file already, or makes a new file. */
export const withRedis = compose => (compose
  ? compose.replace('# A Postgres for', '# A Postgres and a Redis for').replace(/^volumes:/m, `${SERVICE}volumes:`)
  : `# A Redis for your own computer: docker compose up -d\nservices:\n${SERVICE}`)

/** For Spring. Without a short timeout, everybody would wait for a minute if Redis is away. */
export const SETTINGS = `spring.data.redis.host=\${REDIS_HOST:localhost}
spring.data.redis.port=\${REDIS_PORT:6379}
spring.data.redis.connect-timeout=300ms
spring.data.redis.timeout=300ms`
