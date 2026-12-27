// What checks can do with Redis, whatever language asks for it. The comparison with
// the real thing has the same, for a real Redis: tests/redis/real.mjs.

/**
 * @param server  from createRedis
 * @param client  makes what the learner's classes get: a client, or a StringRedisTemplate
 */
export function redisTools(server, client) {
  /** Looks into Redis without being counted. */
  const look = (...words) => { const before = server.heard.length; try { return server.run(...words) } finally { server.heard.length = before } }
  return {
    client,
    /** How many commands came since the last time somebody asked. */
    trips: async () => server.heard.splice(0).length,
    keys: async (pattern = '*') => look('KEYS', pattern).sort(),
    /** Seconds until a key is gone. -1: it stays for ever. -2: there is no such key. */
    ttl: async key => look('TTL', key),
    get: async key => look('GET', key),
    scores: async key => Object.fromEntries(look('ZRANGE', key, '0', '-1', 'WITHSCORES')),
    set: async (...words) => { look('SET', ...words) },
    /** As if some time had passed: now it only has this many seconds left. */
    expire: async (key, seconds) => { look('EXPIRE', key, String(seconds)) },
    empty: async () => { look('FLUSHALL') },
    /** It’s back after a second, and empty. */
    restart: async () => { server.stop(); server.start() },
    stop: async () => server.stop(),
    start: async () => server.start(),
  }
}
