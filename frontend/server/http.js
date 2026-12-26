// What every handler needs: answers, refusals and careful reading.
const MAX_BODY = 1_500_000

export class Refusal extends Error {
  constructor(status, message, headers, more) { super(message); Object.assign(this, { status, headers, more }) }
}

export const reply = (body, status = 200, headers = new Headers()) => {
  headers.set('Cache-Control', 'no-store')
  return Response.json(body, { status, headers })
}

export const isLocal = request => ['localhost', '127.0.0.1'].includes(new URL(request.url).hostname)

export async function readJson(request) {
  // A form on another site can't send this type, so it can't do anything here.
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Refusal(415, 'Send JSON.')
  const text = await request.text()
  if (text.length > MAX_BODY) throw new Refusal(413, 'That’s too much to save.')
  try { return JSON.parse(text) ?? {} } catch { throw new Refusal(400, 'That isn’t valid JSON.') }
}

export const guard = handler => async request => {
  try {
    const from = request.headers.get('sec-fetch-site')
    if (from && from !== 'same-origin') throw new Refusal(403, 'This can only be used from CodeSage.')
    return await handler(request)
  } catch (error) {
    if (error instanceof Refusal) return reply({ error: error.message, ...error.more }, error.status, error.headers)
    console.error(error)
    return reply({ error: 'Something went wrong on our side. Try again in a moment.' }, 500)
  }
}
