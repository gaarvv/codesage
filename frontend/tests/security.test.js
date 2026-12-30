// Spring Security: what real Spring Boot answered (npm run check:spring -- security), ours must answer too.
import { describe, expect, it } from 'vitest'
import { createBrowser } from '../src/engine/browser.js'
import { startApp } from '../src/engine/spring/app.js'
import answers from './spring-boot/security-answers.json'
import { SECURITY } from './spring-boot/security-probes.mjs'
import { short, visitor } from './spring-boot/visitor.mjs'

describe('logins, cookies, tokens and other websites', () => {
  it.each(SECURITY.filter(p => p.fails))('$name doesn’t start', p => {
    expect(() => startApp(p.code, { settings: p.settings })).toThrow()
  })
  it.each(SECURITY.filter(p => !p.fails))('$name', async p => {
    const ask = visitor(startApp(p.code, { settings: p.settings }).request)
    const mine = []
    for (const [method, url, options] of p.requests) mine.push(short(await ask(method, url, options)))
    expect(JSON.parse(JSON.stringify(mine))).toEqual(answers[p.name])
  })
})

describe('a browser', () => {
  const site = () => {
    const seen = []
    const browser = createBrowser(async (method, url, { headers = {}, rawBody } = {}) => {
      seen.push([method, url, headers, rawBody])
      return { headers: url === '/in' ? { 'set-cookie': 'a=1; Path=/\nb=2; Path=/; SameSite=Lax\nc=3; SameSite=Strict\nd=4; Path=/deep' } : url === '/out' ? { 'set-cookie': 'a=; Max-Age=0; Path=/\nb=; Expires=Thu, 01 Jan 1970 00:00:10 GMT; Path=/' } : {} }
    })
    return { browser, seen, cookies: () => seen.at(-1)[2].cookie }
  }
  it('sends its cookies back, to the paths they are for', async () => {
    const { browser, cookies } = site()
    await browser.send('GET', '/in')
    expect(cookies()).toBeUndefined()
    await browser.send('GET', '/x')
    expect(cookies()).toBe('a=1; b=2; c=3')
    await browser.send('GET', '/deep/x')
    expect(cookies()).toBe('a=1; b=2; c=3; d=4')
    await browser.send('GET', '/out')
    await browser.send('GET', '/x')
    expect(cookies()).toBe('c=3')
  })
  it('keeps some of them back from other websites', async () => {
    const { browser, cookies, seen } = site()
    await browser.send('GET', '/in')
    await browser.send('POST', '/x', { from: 'https://evil.example', form: { a: '1 2' } })
    expect(cookies()).toBe('a=1')
    expect(seen.at(-1)[2].origin).toBe('https://evil.example')
    expect(seen.at(-1)[3]).toBe('a=1+2')
    await browser.send('GET', '/x', { from: 'https://evil.example' })
    expect(cookies()).toBe('a=1; b=2')
  })
})
