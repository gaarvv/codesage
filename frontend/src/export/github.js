// The page's side of the upload. The key itself never gets here: see server/github.js.
import { GITHUB_APP } from '../config.js'

export const canUpload = Boolean(GITHUB_APP)
export const connectLink = line => `/api/github?go=${line}`

async function call(method, body) {
  let res
  try {
    res = await fetch('/api/github', { method, headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  } catch { throw new Error('You’re offline. Your project is safe in this browser, so try again later.') }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error ?? 'Something went wrong. Try again in a moment.'), { status: res.status, repo: data.repo, lost: data.lost })
  return data
}
/** The learner's name on GitHub, or null if they aren't connected. */
export const whoAmI = async () => (await call('GET')).login
export const disconnect = () => call('DELETE')
export const upload = work => call('POST', work)

/** Reads "https://github.com/ada/ticket-office" and shorter ways to write it. */
export function readRepo(text) {
  const [, repo] = /^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([\w-]{1,39}\/[\w.-]{1,100}?)(?:\.git)?\/?$/.exec(text.trim()) ?? []
  return repo ?? null
}
