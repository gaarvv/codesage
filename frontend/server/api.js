// Sign-in and saved progress. Each handler takes a web Request and returns a
// Response. The database and Google's keys are passed in, so the tests can run
// all of this without either.
import { createHash, randomBytes } from 'node:crypto'
import { errors, jwtVerify } from 'jose'
import { cleanProgress } from './progress.js'

const SESSION_DAYS = 180
const SESSION = 'codesage_session'
// The page can read this one. It holds no secret: it only says there is a
// session worth asking about, so visitors without one never call the API.
const HINT = 'codesage_signed_in'
const MAX_BODY = 1_500_000

class Refusal extends Error {
  constructor(status, message, headers) { super(message); this.status = status; this.headers = headers }
}

const reply = (body, status = 200, headers = new Headers()) => {
  headers.set('Cache-Control', 'no-store')
  return Response.json(body, { status, headers })
}

// ---- Cookies ----
const hash = token => createHash('sha256').update(token).digest('hex')
const tokenIn = request => request.headers.get('cookie')?.split(/;\s*/).find(c => c.startsWith(`${SESSION}=`))?.slice(SESSION.length + 1) ?? ''

/** `Strict` means other sites can't make requests with this cookie. */
function cookies(request, token) {
  const local = ['localhost', '127.0.0.1'].includes(new URL(request.url).hostname)
  const shared = `Path=/; SameSite=Strict; Max-Age=${token ? SESSION_DAYS * 86400 : 0}${local ? '' : '; Secure'}`
  const headers = new Headers()
  headers.append('Set-Cookie', `${SESSION}=${token}; HttpOnly; ${shared}`)
  headers.append('Set-Cookie', `${HINT}=${token ? 1 : ''}; ${shared}`)
  return headers
}
const signedOut = request => new Refusal(401, 'You’re signed out. Sign in again to keep saving.', cookies(request, ''))

// ---- Requests ----
async function readJson(request) {
  // A form on another site can't send this type, so it can't sign anyone in.
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Refusal(415, 'Send JSON.')
  const text = await request.text()
  if (text.length > MAX_BODY) throw new Refusal(413, 'That’s too much to save.')
  try { return JSON.parse(text) ?? {} } catch { throw new Refusal(400, 'That isn’t valid JSON.') }
}

const guard = handler => async request => {
  try {
    const from = request.headers.get('sec-fetch-site')
    if (from && from !== 'same-origin') throw new Refusal(403, 'This can only be used from CodeSage.')
    return await handler(request)
  } catch (error) {
    if (error instanceof Refusal) return reply({ error: error.message }, error.status, error.headers)
    console.error(error)
    return reply({ error: 'Something went wrong on our side. Try again in a moment.' }, 500)
  }
}

/**
 * @param query     (text, params) => Promise<rows>
 * @param keys      Google's public keys, as a jose key resolver
 * @param clientId  this app's Google client ID
 */
export function createApi({ query, keys, clientId }) {
  /** Trusts the token only if Google signed it, for this app, and it hasn't run out. */
  async function readGoogleToken(credential) {
    if (typeof credential !== 'string') throw new Refusal(400, 'The Google sign-in is missing.')
    try {
      const { payload } = await jwtVerify(credential, keys, {
        audience: clientId, issuer: ['https://accounts.google.com', 'accounts.google.com'], algorithms: ['RS256'], requiredClaims: ['sub', 'exp'], clockTolerance: 10,
      })
      return payload
    } catch (error) {
      // These two mean Google's keys couldn't be fetched, which says nothing about the token.
      if (!(error instanceof errors.JOSEError) || ['ERR_JOSE_GENERIC', 'ERR_JWKS_TIMEOUT'].includes(error.code)) throw error
      throw new Refusal(401, 'Google didn’t confirm that sign-in. Try again.')
    }
  }

  const session = {
    /** Who is signed in, and their progress. */
    async GET(request) {
      const token = tokenIn(request)
      const [row] = token ? await query(
        `SELECT l.id::text, l.name, l.progress, l.version, l.save_id, s.expires_at < now() + make_interval(days => $2::int) AS renew
         FROM sessions s JOIN learners l ON l.id = s.learner_id
         WHERE s.token_hash = $1 AND s.expires_at > now()`, [hash(token), SESSION_DAYS / 2]) : []
      if (!row) throw signedOut(request)
      const { renew, ...learner } = row
      if (!renew) return reply(learner)
      await query('UPDATE sessions SET expires_at = now() + make_interval(days => $2::int) WHERE token_hash = $1', [hash(token), SESSION_DAYS])
      return reply(learner, 200, cookies(request, token))
    },

    /** Signs in with a token from Google's button. */
    async POST(request) {
      const { credential } = await readJson(request)
      const google = await readGoogleToken(credential)
      const name = String(google.given_name || google.name || 'Learner').slice(0, 80)
      // `sub` is Google's permanent ID for a person. Email addresses can change.
      const [learner] = await query(
        `INSERT INTO learners (google_id, name) VALUES ($1, $2)
         ON CONFLICT (google_id) DO UPDATE SET name = EXCLUDED.name
         RETURNING id::text, name, progress, version, save_id`, [google.sub, name])
      const token = randomBytes(32).toString('base64url')
      await query('INSERT INTO sessions (token_hash, learner_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3::int))', [hash(token), learner.id, SESSION_DAYS])
      // Tidy up: the session this browser had before, and any that have run out.
      await query('DELETE FROM sessions WHERE token_hash = $1 OR expires_at < now()', [hash(tokenIn(request))])
      return reply(learner, 200, cookies(request, token))
    },

    async DELETE(request) {
      await query('DELETE FROM sessions WHERE token_hash = $1', [hash(tokenIn(request))])
      return reply({ ok: true }, 200, cookies(request, ''))
    },
  }

  const progress = {
    /**
     * Saves progress if nobody else has saved since `version`. Otherwise
     * answers 409 with the saved copy, for the browser to join with its own.
     * `save` is an ID the browser makes up. If our answer gets lost on the way,
     * it lets the browser recognise its own save later.
     */
    async PUT(request) {
      const { progress: sent, version, save } = await readJson(request)
      const clean = cleanProgress(sent)
      if (!clean || !Number.isInteger(version) || typeof save !== 'string' || save.length > 64) throw new Refusal(400, 'That isn’t progress we can save.')
      const token = hash(tokenIn(request))
      // One statement checks the session, checks the version and saves, so two
      // devices saving at the same moment can't overwrite each other.
      const [saved] = await query(
        `UPDATE learners l SET progress = $2::jsonb, version = l.version + 1, save_id = $4, updated_at = now()
         FROM sessions s
         WHERE s.token_hash = $1 AND s.expires_at > now() AND l.id = s.learner_id AND l.version = $3
         RETURNING l.version`, [token, JSON.stringify(clean), version, save])
      if (saved) return reply(saved)
      const [theirs] = await query(
        `SELECT l.progress, l.version, l.save_id FROM sessions s JOIN learners l ON l.id = s.learner_id
         WHERE s.token_hash = $1 AND s.expires_at > now()`, [token])
      if (!theirs) throw signedOut(request)
      return reply(theirs, 409)
    },
  }

  const account = {
    /** Removes the learner, their progress and every session. */
    async DELETE(request) {
      const gone = await query(
        `DELETE FROM learners l USING sessions s
         WHERE s.token_hash = $1 AND s.expires_at > now() AND l.id = s.learner_id RETURNING l.id`, [hash(tokenIn(request))])
      if (!gone.length) throw signedOut(request)
      return reply({ ok: true }, 200, cookies(request, ''))
    },
  }

  const guarded = methods => Object.fromEntries(Object.entries(methods).map(([method, handler]) => [method, guard(handler)]))
  return { session: guarded(session), progress: guarded(progress), account: guarded(account) }
}
