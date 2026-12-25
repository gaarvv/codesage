// Talks to the CodeSage backend, which passes questions to the AI model.
const API = import.meta.env.VITE_API_URL || 'http://localhost:8001'
const AWAY = 'Sage can’t be reached right now. The written hints still work.'

async function post(path, body) {
  let res, data
  try {
    res = await fetch(`${API}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90000),
    })
    data = await res.json()
  } catch {
    throw new Error(AWAY)
  }
  if (!res.ok || !data || data.error) throw new Error(AWAY)
  return data
}

const LANGUAGE = { sql: 'PostgreSQL', mongo: 'MongoDB shell', node: 'Node.js', spring: 'Java with Spring Boot' }
const text = v => (typeof v === 'string' ? v.trim() : '')

export async function askMentor({ level, code, problem }) {
  const { hint } = await post('mentor', { language: LANGUAGE[level.kind], task: level.task, code: code.slice(0, 6000), problem: (problem ?? '').slice(0, 1000) })
  if (!text(hint)) throw new Error(AWAY)
  return text(hint)
}

export async function reviewCode({ language, code }) {
  const data = await post('analyze', { language: LANGUAGE[language], code })
  const list = v => (Array.isArray(v) ? v : [])
  const notes = [
    ...list(data.bugs).map(b => [text(b?.issue), text(b?.fix)].filter(Boolean).join('. ')),
    ...list(data.suggestions).map(s => text(s?.description)),
  ].filter(Boolean)
  return { summary: text(data.summary) || 'Sage had nothing to add.', notes: notes.slice(0, 5) }
}
