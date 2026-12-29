// Talks to the CodeSage backend, which passes questions to the AI model.
import { proveHuman } from './human.js'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8001'
const AWAY = 'Sage can’t be reached right now. The written hints still work.'

const NOT_SURE = 'Sage couldn’t check that you’re a person. Reload the page, and turn off your ad blocker for this site if you use one. The written hints still work.'

const busy = seconds => (seconds > 90
  ? 'You’ve asked Sage a lot today. Try again tomorrow. The written hints still work.'
  : 'That’s a lot of questions at once. Give Sage a minute, then ask again.')

async function post(path, body, human) {
  let token
  try { token = await proveHuman(human) } catch { throw new Error(NOT_SURE) }
  let res, data
  try {
    res = await fetch(`${API}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { 'X-Turnstile-Token': token }) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90000),
    })
    data = await res.json()
  } catch {
    throw new Error(AWAY)
  }
  if (res.status === 429) throw new Error(busy(Number(res.headers.get('Retry-After'))))
  if (res.status === 403) throw new Error(NOT_SURE)
  if (!res.ok || !data || data.error) throw new Error(AWAY)
  return data
}

// Lessons on code design are written in one of two languages, and mostly need no framework.
const LANGUAGE = { sql: 'PostgreSQL', mongo: 'MongoDB shell', node: 'Node.js', spring: 'Java with Spring Boot', java: 'Java 21', js: 'JavaScript for Node.js', traffic: 'system design, a drawing in words', interview: 'a system design interview' }
const text = v => (typeof v === 'string' ? v.trim() : '')

export async function askMentor({ level, code, problem }, human) {
  const { hint } = await post('mentor', { language: LANGUAGE[level.language ?? level.kind], task: level.task, code: code.slice(0, 6000), problem: (problem ?? '').slice(0, 1000) }, human)
  if (!text(hint)) throw new Error(AWAY)
  return text(hint)
}

export async function reviewCode({ language, code }, human) {
  const data = await post('analyze', { language: LANGUAGE[language], code: code.slice(0, 12000) }, human)
  const list = v => (Array.isArray(v) ? v : [])
  const notes = [
    ...list(data.bugs).map(b => [text(b?.issue), text(b?.fix)].filter(Boolean).join('. ')),
    ...list(data.suggestions).map(s => text(s?.description)),
  ].filter(Boolean)
  return { summary: text(data.summary) || 'Sage had nothing to add.', notes: notes.slice(0, 5) }
}
