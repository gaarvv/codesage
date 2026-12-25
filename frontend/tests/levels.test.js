// Every level must be solvable by its own solution, and never by its starter.
import { describe, expect, it } from 'vitest'
import * as sql from '../src/engine/sqlEngine.js'
import * as mongo from '../src/engine/mongoEngine.js'
import * as node from '../src/engine/nodeEngine.js'
import * as spring from '../src/engine/springEngine.js'
import { LEVELS as sqlLevels } from '../src/content/sqlLevels.js'
import { LEVELS as mongoLevels } from '../src/content/mongoLevels.js'
import { LEVELS as nodeLevels } from '../src/content/nodeLevels.js'
import { LEVELS as springLevels } from '../src/content/springLevels.js'

const engines = { sql, mongo, node, spring }

describe.each([...sqlLevels, ...mongoLevels, ...nodeLevels, ...springLevels])('$id $name', level => {
  const engine = engines[level.kind]

  it('is solved by its solution', async () => {
    const result = await engine.grade({ level, code: level.solution })
    expect(result, JSON.stringify(result)).toMatchObject({ ok: true })
  })

  it('is not solved before you start', async () => {
    expect((await engine.grade({ level, code: level.starter ?? '' })).ok).toBe(false)
  })

  it('has complete teaching material', () => {
    expect(level.hints).toHaveLength(3)
    for (const field of ['title', 'story', 'example', 'task', 'takeaway']) expect(level[field]).toBeTruthy()
    if (level.mode === 'write') expect(level.starter).toBeTruthy()
  })

  if (level.mode === 'build') {
    it('is solved by tapping its tiles', async () => {
      const tapped = []
      const spare = [...level.tiles]
      let rest = level.solution.trim()
      while (rest) {
        const tile = spare.filter(t => rest.startsWith(t)).sort((a, b) => b.length - a.length)[0]
        expect(tile, `no tile left for: ${rest}`).toBeTruthy()
        spare.splice(spare.indexOf(tile), 1)
        rest = rest.slice(tile.length).trim()
        tapped.push(tile)
      }
      const code = tapped.join(level.joiner ?? ' ')
      expect(await engine.grade({ level, code })).toMatchObject({ ok: true })
    })
  }

  if (level.kind !== 'node') {
    it('has an example that runs', async () => {
      if (level.id === 'pg-3') return // its example uses an imaginary table
      const result = await engine.run({ code: level.example, setup: level.setup })
      expect(result.error, JSON.stringify(result.error)).toBeUndefined()
    })
  }
})
