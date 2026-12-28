// Runs the files of a project the way Node would: with require, module, exports,
// and only the parts of Node that the course uses.
import { parser } from '@lezer/javascript'
import { didYouMean } from '../java/values.js'
import { Buffer, crypto, promisify } from './crypto.js'
import { EventEmitter } from './events.js'
import { dispatch, makeExpress } from './express.js'
import { format, inspect } from './inspect.js'
import { kafkaPackage } from './kafka.js'
import { createPg, createPglite } from './pg.js'
import { redisPackage } from '../redis/client.js'
import { createRedis } from '../redis/server.js'
import { assertLoose, assertStrict, createTests } from './testing.js'

const ROOT = '/app'
/** "/app/routes/../fares" becomes "/app/fares". */
function tidyPath(path) {
  const out = []
  for (const part of path.split('/')) { if (part === '..') out.pop(); else if (part && part !== '.') out.push(part) }
  return `/${out.join('/')}`
}
const folderOf = path => path.replace(/\/[^/]*$/, '') || '/'
const join = (...parts) => tidyPath(parts.join('/'))

export class NodeProblem extends Error {}
export class Exit extends Error { constructor(code) { super(`The program ended itself with process.exit(${code})`); this.code = code } }

/** Finds where the code stops making sense, which the browser doesn't tell. */
export function syntaxError(name, code) {
  try { new Function('require', 'module', 'exports', code.replace(/^#!.*/, '')); return null } catch (e) {
    if (!(e instanceof SyntaxError)) return null
    if (/import (statement|declaration)|Unexpected token 'export'|import call|\bimport\b.*module/i.test(e.message) || /^\s*(import\s.+from|export\s)/m.test(code)) return new NodeProblem('This project uses require() and module.exports, so import and export don’t work here.', { cause: { line: code.split('\n').findIndex(l => /^\s*(import|export)\b/.test(l)) + 1 } })
    let at = null
    parser.parse(code).iterate({ enter: n => { if (at === null && n.type.isError) at = n.from } })
    // A missing bracket is only noticed at the end. The line before is more useful then.
    const line = at === null ? null : code.slice(0, at).trimEnd().split('\n').length
    return new NodeProblem(`${e.message}.`, { cause: { line, syntax: true } })
  }
}

/** The engine writes this[#prices] in its messages, but nobody types it like that. */
export const readable = message => String(message).replace(/\[(#\w+)\]/g, '.$1')
/** Every line an error went through in these files, the last one first: { name, line }. */
export function placesOf(error, files) {
  const out = []
  for (const [, path, line] of String(error?.stack ?? '').matchAll(/(\/app\/[\w./-]+?\.(?:js|json)):(\d+)/g)) {
    const name = path.slice(ROOT.length + 1)
    if (name in files) out.push({ name, line: Number(line) - 2 })
  }
  return out
}
/** Where an error came from in the learner's own files. */
export const placeOf = (error, files) => placesOf(error, files)[0] ?? null

/** Runs something as soon as everything that waits had its turn. Browsers let a short timer wait 4 ms, and with 2,000 of them that’s long. */
function soon(fn, ...args) {
  const { port1, port2 } = new MessageChannel()
  const stop = () => port1.close()
  port1.onmessage = () => { stop(); fn(...args) }
  port2.postMessage(null)
  return stop
}

/**
 * @param files  { name: code }
 * @param env    what process.env holds
 * @param db     a Postgres, if the code needs one
 * @param clock  other timers than the usual ones: { setTimeout, clearTimeout }. Then, two callers are played.
 * @param redis  a server from redis/server.js, if it's not one of its own
 * @param world  other services it can talk to, and their clock (see world/world.js). They know this one as `name`.
 * @param home   the folder this program lives in. The names of all files begin with it.
 */
export function startProgram(files, { env = {}, db, modules = {}, clock: other, redis = createRedis(), world, name: called, home = '', shared } = {}) {
  const BASE = home ? `${ROOT}/${home}` : ROOT
  const clock = other ?? world?.clock ?? { setTimeout: (...a) => setTimeout(...a), clearTimeout: id => clearTimeout(id) }
  const logs = []
  const timers = new Set()
  const servers = new Map()
  const signals = new EventEmitter()
  const suites = []
  let nextPort = 40000
  const write = level => (...args) => { if (logs.length < 200) logs.push({ level, text: format(...args) }) }
  const console = { log: write('log'), info: write('log'), debug: write('log'), warn: write('warn'), error: write('error'), trace: write('error'), dir: v => write('log')(inspect(v)), table: v => write('log')(inspect(v)), time() {}, timeEnd() {}, group() {}, groupEnd() {} }

  // ---- Timers, as objects with unref(), and all stopped at the end ----
  const timer = (start, stop, once) => (fn, ms, ...args) => {
    if (typeof fn !== 'function') throw new TypeError(`The "callback" argument must be of type function. Received ${inspect(fn)}`)
    const t = { unref: () => t, ref: () => t, hasRef: () => true, stop: () => { stop(id); timers.delete(t) } }
    const id = start((...a) => { if (once) timers.delete(t); try { fn(...a) } catch (e) { crash(e) } }, ms, ...args)
    timers.add(t)
    return t
  }
  const played = other ?? world?.clock
  const immediate = timer(played ? (fn, _, ...a) => played.setTimeout(fn, 0, ...a) : (fn, _, ...a) => soon(fn, ...a), played ? played.clearTimeout : stop => stop(), true)
  const time = {
    setTimeout: timer(clock.setTimeout, clock.clearTimeout, true), setInterval: world ? timer(world.clock.setInterval, world.clock.clearInterval, false) : timer(setInterval, clearInterval, false),
    clearTimeout: t => t?.stop?.(), clearInterval: t => t?.stop?.(), setImmediate: (fn, ...a) => immediate(fn, undefined, ...a), clearImmediate: t => t?.stop?.(),
  }
  const crash = e => { if (!(e instanceof Exit)) write('error')(e) }
  const redisModule = redisPackage(redis, {
    ...(other && { pause: () => new Promise(done => { time.setTimeout(done, 0) }) }),
    crash: e => write('error')(`${e.message}. Nobody listens to this client’s errors, so a real program would end here. Write redis.on('error', …).`),
  })

  // ---- The network: apps that listen, and fetch() to reach them ----
  const network = {
    listen(app, wanted, started) {
      const server = new EventEmitter()
      const port = wanted || nextPort++
      server.listening = false
      server.address = () => (server.listening ? { port, family: 'IPv4', address: '127.0.0.1' } : null)
      server.close = done => { if (servers.get(port)?.server === server) servers.delete(port); server.listening = false; queueMicrotask(() => { server.emit('close'); done?.() }); return server }
      server.closeAllConnections = () => {}
      server.unref = () => server
      if (started) server.once('listening', () => started())
      const taken = servers.has(port)
      if (!taken) { servers.set(port, { app, server }); server.listening = true }
      time.setTimeout(() => {
        if (!taken) return server.emit('listening')
        const error = Object.assign(new Error(`listen EADDRINUSE: address already in use :::${port}`), { code: 'EADDRINUSE', port })
        // Express 5 hands this error to the function that was meant for the start.
        if (server.listenerCount('error')) server.emit('error', error); else started?.(error)
      }, 0)
      return server
    },
  }
  /** Asks another service. What goes wrong looks as it does in Node. */
  async function visit(url, { method, headers, body, signal }) {
    const { reply, fail, to } = await world.ask(called, url.href, { method, headers, body }, signal)
    if (reply) return new Response([204, 304].includes(reply.status) ? null : reply.text, { status: reply.status, headers: reply.headers })
    if (fail === 'late') throw signal.reason
    const [code, message] = { off: ['ECONNREFUSED', `connect ECONNREFUSED ${url.host}`], unknown: ['ENOTFOUND', `getaddrinfo ENOTFOUND ${url.hostname}`], lost: ['UND_ERR_SOCKET', 'other side closed'] }[fail]
    throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error(message), { code }), service: to })
  }
  async function reach(target, options = {}) {
    const url = new URL(target?.url ?? target)
    const { method = 'GET', headers = {}, body, signal } = options
    signal?.throwIfAborted()
    const found = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ? servers.get(Number(url.port || 80)) : null
    const typed = body !== undefined && !new Headers(headers).has('content-type') ? { 'content-type': 'text/plain;charset=UTF-8' } : {}
    if (!found && world) return visit(url, { method: method.toUpperCase(), headers: { ...typed, ...Object.fromEntries(new Headers(headers)) }, body: body === undefined ? undefined : String(body), signal })
    if (!found) throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error(`connect ECONNREFUSED ${url.host}`), { code: 'ECONNREFUSED' }) })
    const sent = { ...typed, ...Object.fromEntries(new Headers(headers)) }
    const answer = dispatch(found.app, { method: method.toUpperCase(), url: url.pathname + url.search, headers: { host: url.host, ...sent }, rawBody: body === undefined ? undefined : String(body), patience: 20_000 })
    const given = signal ? await Promise.race([answer, new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))]) : await answer
    return new Response([204, 304].includes(given.status) ? null : given.text, { status: given.status, headers: given.headers })
  }

  // ---- What can be required ----
  const unhandled = []
  const express = makeExpress(network, (e, text) => { unhandled.push(e); queueMicrotask(() => queueMicrotask(() => write('error')(text))) }, path => files[nameOf(path)]) // after 'finish', like the real one
  const events = Object.assign(EventEmitter, { default: EventEmitter })
  const tooMuch = (what, name) => { throw new Error(`${what} doesn’t work on CodeSage. ${name}`) }
  const nameOf = path => tidyPath(String(path).startsWith('/') ? String(path) : `${BASE}/${path}`).slice(ROOT.length + 1)
  const read = (path, encoding) => {
    const name = nameOf(path)
    if (!(name in files)) throw Object.assign(new Error(`ENOENT: no such file or directory, open '${path}'`), { code: 'ENOENT', path })
    return encoding ? files[name] : Buffer.from(files[name])
  }
  const encodingOf = o => (typeof o === 'string' ? o : o?.encoding)
  const pg = db && createPg(db, other ? { pause: () => new Promise(done => { time.setTimeout(done, 0) }), busy: other.busy } : world && { busy: world.clock.busy, timer: world.clock, shared, schema: called })
  const BUILT_IN = {
    express: () => express,
    events: () => events,
    crypto: () => crypto,
    buffer: () => ({ Buffer }),
    util: () => ({ promisify, inspect: v => inspect(v), format, isDeepStrictEqual: (a, b) => { try { assertStrict.deepEqual(a, b); return true } catch { return false } } }),
    path: () => ({ join: (...p) => (p[0]?.startsWith('/') ? join(...p) : join(...p).slice(1)), resolve: (...p) => join(...(p.some(x => x.startsWith('/')) ? p.slice(p.findLastIndex(x => x.startsWith('/'))) : [BASE, ...p])), dirname: folderOf, basename: (p, end = '') => p.split('/').pop().replace(new RegExp(`${end.replace(/\./g, '\\.')}$`), ''), extname: p => /\.[^./]+$/.exec(p)?.[0] ?? '' }),
    fs: () => ({ readFileSync: (p, o) => read(p, encodingOf(o)), existsSync: p => { try { read(p); return true } catch { return false } }, promises: { readFile: async (p, o) => read(p, encodingOf(o)) } }),
    'fs/promises': () => ({ readFile: async (p, o) => read(p, encodingOf(o)) }),
    'timers/promises': () => ({ setTimeout: (ms, value) => new Promise(resolve => { time.setTimeout(() => resolve(value), ms) }) }),
    timers: () => time,
    http: () => ({ createServer: app => { if (!app?.isApp) tooMuch('A server without Express', 'Give it your Express app.'); let s; const server = { listen: (port, done) => { s = network.listen(app, port, done); return s }, close: done => s?.close(done), address: () => s?.address() }; return server } }),
    assert: () => assertLoose,
    'assert/strict': () => assertStrict,
    test: () => { const last = suites.at(-1) ?? (suites.push(createTests()), suites[0]); return last.module },
    redis: () => redisModule,
    '@confluentinc/kafka-javascript': () => (kafkaModule ??= kafkaPackage(world, called, { crash(e) { write('error')(e); if (e instanceof Error) unhandled.push(e) } })),
    ...modules,
    ...(pg && { pg: () => pg.module, '@electric-sql/pglite': () => createPglite(db) }),
  }

  let kafkaModule = null
  const exits = []
  const process = {
    env: { ...env }, argv: ['node', `${BASE}/server.js`], cwd: () => BASE, uptime: () => (world ? world.clock.globals.performance : performance).now() / 1000, pid: 1, version: 'v24.0.0', platform: 'linux', exitCode: undefined,
    memoryUsage: () => ({ rss: 50_000_000, heapUsed: 10_000_000, heapTotal: 20_000_000 }), hrtime: { bigint: () => BigInt(Math.round(performance.now() * 1e6)) },
    nextTick: (fn, ...a) => queueMicrotask(() => fn(...a)),
    stdout: { write: text => { write('log')(String(text).replace(/\n$/, '')); return true } }, stderr: { write: text => { write('error')(String(text).replace(/\n$/, '')); return true } },
    exit: (code = process.exitCode ?? 0) => { exits.push(code); throw new Exit(code) },
    on: (name, fn) => { signals.on(name, fn); return process }, once: (name, fn) => { signals.once(name, fn); return process }, off: (name, fn) => { signals.off(name, fn); return process },
    emit: (name, ...args) => signals.emit(name, ...args),
  }

  // ---- Modules ----
  const cache = new Map()
  const find = path => [path, `${path}.js`, `${path}.json`, `${path}/index.js`].map(p => p.slice(ROOT.length + 1)).find(p => p in files)
  function requireFrom(folder) {
    const load = wanted => {
      if (typeof wanted !== 'string') throw new TypeError(`require() needs a text, but got ${inspect(wanted)}`)
      if (/^\.{0,2}\//.test(wanted)) {
        const name = find(tidyPath(wanted.startsWith('/') ? wanted : `${folder}/${wanted}`))
        if (!name) {
          const near = didYouMean(wanted.replace(/^.*\//, '').replace(/\.js$/, ''), Object.keys(files).map(f => f.replace(/^.*\//, '').replace(/\.js(on)?$/, '')))
          if (home && tidyPath(`${folder}/${wanted}`).split('/')[2] !== home) throw new NodeProblem(`Cannot find module '${wanted}'. That belongs to another service, and services share no files. Ask it with fetch, or listen to its events.`)
          throw new NodeProblem(`Cannot find module '${wanted}'.${near ? ` ${near.trim()}` : ''} Your files are: ${Object.keys(files).join(', ')}.`)
        }
        return run(name)
      }
      const known = wanted.replace(/^node:/, '')
      if (known === 'test' && !wanted.startsWith('node:')) throw new NodeProblem('Cannot find module \'test\'. It’s called \'node:test\'.')
      if (known in BUILT_IN) return BUILT_IN[known]()
      if (find(`${folder}/${wanted}`)) throw new NodeProblem(`Cannot find module '${wanted}'. For a file of your own, write './${wanted}'.`)
      throw new NodeProblem(`Cannot find module '${wanted}'. Available here: ${Object.keys(BUILT_IN).filter(k => !k.includes('/') || k.includes('@')).join(', ')}.`)
    }
    return Object.assign(load, { main: undefined })
  }
  function run(name) {
    if (cache.has(name)) return cache.get(name).exports
    const code = files[name]
    const path = `${ROOT}/${name}`
    const module = { exports: {}, id: path, filename: path, loaded: false }
    cache.set(name, module)
    if (name.endsWith('.json')) return (module.exports = JSON.parse(code))
    const wrong = syntaxError(name, code)
    if (wrong) throw Object.assign(wrong, { file: name })
    try {
      const names = { require: requireFrom(folderOf(path)), module, exports: module.exports, __filename: path, __dirname: folderOf(path), console, process, Buffer, fetch: reach, ...time, ...world?.clock.globals, global: undefined }
      new Function(...Object.keys(names), `'use strict';${code.replace(/^#!.*/, '')}\n//# sourceURL=${path}`).call(module.exports, ...Object.values(names))
      module.loaded = true
    } catch (e) { cache.delete(name); throw e }
    return module.exports
  }

  return {
    logs, network, express, redis, redisModule, env: process.env, exits, unhandled,
    load: name => run(find(`${BASE}/${name.replace(/^\.\//, '')}`) ?? name),
    fetch: reach,
    signal: name => signals.emit(name, name),
    /** Runs the tests of these files, and gives back what each one said. */
    async test(names) {
      const results = []
      for (const name of names) {
        suites.push(createTests())
        try { run(name) } catch (e) { results.push({ name, ok: false, message: e.message, error: e }); suites.pop(); continue }
        results.push(...await suites.pop().run())
      }
      return results
    },
    /** Answers one request, with the app that listens. */
    answer: request => { const [found] = servers.values(); return dispatch(found.app, { ...request, patience: 20_000, clock }) },
    get listens() { return servers.size > 0 },
    stop() { for (const t of [...timers]) t.stop(); servers.clear(); kafkaModule?.leave(); return pg?.stop() },
  }
}
