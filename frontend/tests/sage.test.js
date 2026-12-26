// Asking Sage: the bot check, what's sent, and what a learner reads when it doesn't work.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const LEVEL = { kind: 'sql', task: 'Find the trains' }
const answer = (status, body, headers) => new Response(JSON.stringify(body), { status, headers })
let sent, widget, reply, solve

/** Loads the page's code fresh, with a Cloudflare that lives in this file. */
async function sage(siteKey) {
  vi.resetModules()
  vi.doMock('../src/config.js', () => ({ TURNSTILE_SITE_KEY: siteKey }))
  return import('../src/game/sage.js')
}
const human = () => ({ box: { parentElement: { clientWidth: 400 } }, onShow: vi.fn() })
const ask = async (key, who = human()) => (await sage(key)).askMentor({ level: LEVEL, code: 'SELECT 1', problem: null }, who)

beforeEach(() => {
  sent = []
  widget = { scripts: [], shown: [], removed: [], blocked: false }
  reply = () => answer(200, { hint: ' Which clause filters? ' })
  solve = options => options.callback('a-token')
  vi.stubGlobal('fetch', async (url, options) => { sent.push({ url, ...options }); return reply() })
  vi.stubGlobal('document', {
    documentElement: { dataset: { theme: 'dark' } },
    createElement: () => ({ remove() {} }),
    head: { append(tag) { widget.scripts.push(tag.src); setTimeout(() => (widget.blocked ? tag.onerror() : tag.onload())) } },
  })
  vi.stubGlobal('window', { turnstile: {
    render(box, options) { widget.shown.push(options); setTimeout(() => solve(options)); return 'w1' },
    remove(id) { widget.removed.push(id) },
  } })
})

describe('without a site key', () => {
  it('asks straight away and never loads Cloudflare', async () => {
    expect(await ask('')).toBe('Which clause filters?')
    expect(widget.scripts).toEqual([])
    expect(sent[0].headers).toEqual({ 'Content-Type': 'application/json' })
  })
})

describe('with a site key', () => {
  it('sends a fresh token with every question, and takes the widget away again', async () => {
    const { askMentor, reviewCode } = await sage('key')
    await askMentor({ level: LEVEL, code: 'x' }, human())
    reply = () => answer(200, { summary: 'Fine' })
    await reviewCode({ language: 'sql', code: 'x' }, human())
    expect(sent.map(s => s.headers['X-Turnstile-Token'])).toEqual(['a-token', 'a-token'])
    expect(widget.scripts).toHaveLength(1)
    expect(widget.shown).toHaveLength(2)
    expect(widget.shown[0]).toMatchObject({ sitekey: 'key', appearance: 'interaction-only', theme: 'dark' })
    expect(widget.removed).toEqual(['w1', 'w1'])
  })

  it('says when the learner has to tick the box', async () => {
    const who = human()
    solve = o => { o['before-interactive-callback'](); o['after-interactive-callback'](); o.callback('t') }
    await ask('key', who)
    expect(who.onShow.mock.calls).toEqual([[true], [false]])
  })

  it.each(['error-callback', 'timeout-callback', 'unsupported-callback'])('asks nothing after %s', async name => {
    solve = o => o[name]('300030')
    await expect(ask('key')).rejects.toThrow('that you’re a person')
    expect(sent).toEqual([])
    expect(widget.removed).toEqual(['w1'])
  })

  it('explains a blocked script, and tries again next time', async () => {
    widget.blocked = true
    const { askMentor } = await sage('key')
    await expect(askMentor({ level: LEVEL, code: 'x' }, human())).rejects.toThrow('ad blocker')
    widget.blocked = false
    expect(await askMentor({ level: LEVEL, code: 'x' }, human())).toBe('Which clause filters?')
  })
})

describe('when the tutor says no', () => {
  it.each([
    [429, { 'Retry-After': '40' }, 'Give Sage a minute'],
    [429, { 'Retry-After': '30000' }, 'Try again tomorrow'],
    [403, {}, 'that you’re a person'],
    [500, {}, 'can’t be reached'],
  ])('%i %o', async (status, headers, words) => {
    reply = () => answer(status, { detail: 'No' }, headers)
    await expect(ask('')).rejects.toThrow(words)
  })
})
