// Programs that tell others through Kafka, and hear from them: errors, retries, dead letters, batches, acknowledgements.
// Ours must hear what a real Kafka with the real Spring behind it heard, see services/listeners.mjs and services/listener-answers.json.
import { describe, expect, it } from 'vitest'
import { ours } from './services/clients.mjs'
import { answers, PROGRAMS } from './services/listeners.mjs'

describe('programs that hear events do so like the real ones', () => {
  const real = answers()
  it.each(PROGRAMS)('$name', async p => {
    expect(real[p.name]?.length, 'Run npm run check:services -- listeners first').toBeGreaterThan(0)
    expect(await ours(p)).toEqual(real[p.name])
  })
})
