// Programs that ask other services: RestClient, HTTP interfaces, versions, and requests passed on as they are.
// Ours must answer as real Spring Boot did, see services/clients.mjs and services/client-answers.json.
import { describe, expect, it } from 'vitest'
import { answers, ours, PROGRAMS } from './services/clients.mjs'

describe('programs that ask others answer like the real ones', () => {
  const real = answers()
  it.each(PROGRAMS)('$name', async p => {
    expect(real[p.name]?.length, 'Run npm run check:services -- clients first').toBeGreaterThan(0)
    expect(await ours(p)).toEqual(real[p.name])
  })
})
