// What the page collects before somebody takes a drawing home: its numbers, and the simulation.
import { readFileSync } from 'node:fs'
import { study } from '../../src/traffic/study.js'

const simulator = Object.fromEntries(['drawing.js', 'goals.js', 'parts.js', 'simulate.js'].map(name => [name, readFileSync(new URL(`../../src/traffic/${name}`, import.meta.url), 'utf8')]))

export const homeOf = (build, files) => (build.kind === 'traffic' ? { facts: study(files['system.json'], build.scene, build.checks), simulator } : undefined)
