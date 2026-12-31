import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The page side of the engines, with a worker that only does what the test tells it to.
let worker, client
class FakeWorker {
  constructor() { worker = this; this.sent = []; this.ended = false }
  postMessage(message) { this.sent.push(message); if (['warm', 'ready'].includes(message.action)) this.says({ id: message.id, result: true }) }
  terminate() { this.ended = true }
  says(data) { queueMicrotask(() => this.onmessage({ data })) }
  idOf(action) { return this.sent.filter(m => m.action === action).at(-1).id }
}

beforeEach(async () => { vi.useFakeTimers(); vi.stubGlobal('Worker', FakeWorker); vi.resetModules(); client = await import('../src/engine/client.js') })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const outcome = promise => { const it = { state: 'waiting' }; promise.then(value => Object.assign(it, { state: 'done', value }), error => Object.assign(it, { state: 'failed', value: error.message })); return it }
const pass = ms => vi.advanceTimersByTimeAsync(ms)

describe('how long an engine may take', () => {
  it('doesn’t count the time in which a question of the app window waits behind a long check', async () => {
    const check = outcome(client.grade('spring', 'x', { 'A.java': '' })); await pass(0)
    const asked = outcome(client.askApp('spring', { method: 'GET', url: '/' }))
    for (let i = 0; i < 6; i++) { await pass(3000); worker.says({ id: worker.idOf('grade'), beat: { ok: false } }) }
    await pass(2000)
    expect([check.state, asked.state, worker.ended]).toEqual(['waiting', 'waiting', false])
    worker.says({ id: worker.idOf('grade'), result: { ok: true } }); await pass(5900) // Only now it's the turn of the question.
    expect(check).toEqual({ state: 'done', value: { ok: true } })
    expect(asked.state).toBe('waiting')
    worker.says({ id: worker.idOf('ask'), result: { status: 200 } }); await pass(0)
    expect(asked).toEqual({ state: 'done', value: { status: 200 } })
  })

  it('stops a check that says nothing for eight seconds, and shows what it had until then', async () => {
    const check = outcome(client.grade('spring', 'x', { 'A.java': '' })); await pass(0)
    const asked = outcome(client.askApp('spring', { method: 'GET', url: '/' }))
    await pass(5000); worker.says({ id: worker.idOf('grade'), beat: { tests: ['one'] } })
    await pass(7900); expect(worker.ended).toBe(false)
    await pass(200)
    expect(worker.ended).toBe(true)
    expect(check).toEqual({ state: 'done', value: { tests: ['one'] } })
    expect(asked).toEqual({ state: 'failed', value: expect.stringContaining('ran for too long') })
  })

  it('stops an app that never answers, even if others behind it do', async () => {
    const never = outcome(client.askApp('spring', { method: 'GET', url: '/never' }))
    const id = worker.idOf('ask')
    for (let i = 0; i < 5; i++) { await pass(1000); const other = outcome(client.askApp('spring', { method: 'GET', url: '/' })); worker.says({ id: worker.idOf('ask'), result: { status: 200 } }); await pass(0); expect(other.state).toBe('done') }
    expect(worker.idOf('ask')).toBeGreaterThan(id); expect(never.state).toBe('waiting')
    await pass(1100)
    expect(never).toEqual({ state: 'failed', value: expect.stringContaining('ran for too long') })
  })
})
