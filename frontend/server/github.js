// Puts a learner's project into a repository of their own. The learner's GitHub
// key is never stored: it travels in an encrypted cookie that only this server
// can read, and that runs out after 8 hours at most.
import { createHash, randomBytes } from 'node:crypto'
import { EncryptJWT, jwtDecrypt } from 'jose'
import { guard, isLocal, readJson, Refusal, reply } from './http.js'
import { PATH } from './progress.js'

const PASS = 'codesage_github'
const STATE = 'codesage_github_state'
const HOURS = 8
/** The project to come back to: a course, one of its modules, or its diary. */
const PROJECT = /^[a-z]{1,20}(-(m\d{1,2}|[a-z]{1,20}))?$/
const NAME = /^[A-Za-z0-9._-]{1,100}$/
const REPO = /^[\w.-]{1,100}\/[\w.-]{1,100}$/

const cookieIn = (request, name) => request.headers.get('cookie')?.split(/;\s*/).find(c => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? ''

/**
 * @param clientId, clientSecret  of the GitHub App
 * @param slug  the app's name in github.com/apps/…
 * @param fetch, web, api  for the tests
 */
export function createGithub({ clientId, clientSecret, slug, fetch = globalThis.fetch, web = 'https://github.com', api = 'https://api.github.com' }) {
  const ready = Boolean(clientId && clientSecret && slug)
  const key = () => createHash('sha256').update(`codesage github pass ${clientSecret}`).digest()

  // `Lax`, because the learner comes back to us from GitHub's own site.
  const setCookie = (request, name, value, seconds, site) => `${name}=${value}; HttpOnly; Path=/api/github; SameSite=${site}; Max-Age=${value ? seconds : 0}${isLocal(request) ? '' : '; Secure'}`
  const forget = request => new Headers([['Set-Cookie', setCookie(request, PASS, '', 0, 'Strict')]])
  const disconnected = request => new Refusal(401, 'You’re not connected to GitHub any more. Connect again.', forget(request))

  async function passOf(request) {
    try { return (await jwtDecrypt(cookieIn(request, PASS), key())).payload } catch { return null }
  }

  /** Talks to GitHub. `allow` lists the answers that aren't a mistake. */
  async function call(token, method, path, body, allow = []) {
    const res = await fetch(`${api}${path}`, {
      method, body: body && JSON.stringify(body),
      headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'user-agent': 'CodeSage', 'x-github-api-version': '2022-11-28', ...(body && { 'content-type': 'application/json' }) },
    })
    const data = res.status === 204 ? null : await res.json().catch(() => null)
    if (res.ok || allow.includes(res.status)) return { status: res.status, data }
    throw Object.assign(new Error(`GitHub answered ${res.status} to ${method} ${path.split('?')[0]}: ${data?.message}`), { github: res.status })
  }

  // ---- Connecting ----
  const redirect = (to, cookies = []) => new Response(null, { status: 302, headers: [['Location', to], ['Cache-Control', 'no-store'], ...cookies.map(c => ['Set-Cookie', c])] })
  const callback = request => `${new URL(request.url).origin}/api/github`

  function go(request, line) {
    const state = `${line}.${randomBytes(24).toString('base64url')}`
    const to = `${web}/login/oauth/authorize?${new URLSearchParams({ client_id: clientId, redirect_uri: callback(request), state })}`
    return redirect(to, [setCookie(request, STATE, state, 1800, 'Lax')])
  }

  /** The learner comes back from GitHub, with a code we can swap for their key. */
  async function back(request, params) {
    const state = cookieIn(request, STATE)
    const line = state.split('.')[0]
    if (!state || state !== params.get('state') || !PROJECT.test(line)) return redirect('/?github=stale')
    const done = (answer, cookies = []) => redirect(`/project/${line}?github=${answer}`, [setCookie(request, STATE, '', 0, 'Lax'), ...cookies])
    if (!params.get('code')) return done('no')
    const swap = await fetch(`${web}/login/oauth/access_token`, {
      method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code: params.get('code'), redirect_uri: callback(request) }),
    })
    const { access_token: token, expires_in: seconds } = await swap.json().catch(() => ({}))
    if (!token) return done('no')
    const { data: user } = await call(token, 'GET', '/user')
    const { data: { installations = [] } } = await call(token, 'GET', '/user/installations?per_page=100')
    // They've said who they are. The app also has to be allowed to make a repository.
    const allowed = installations.some(i => i.app_slug === slug && i.account?.login === user.login)
    if (!allowed) return params.has('installation_id') ? done('no') : redirect(`${web}/apps/${slug}/installations/new?${new URLSearchParams({ state })}`)
    const life = Math.min(seconds ?? HOURS * 3600, HOURS * 3600)
    const pass = await new EncryptJWT({ token, login: user.login }).setProtectedHeader({ alg: 'dir', enc: 'A256GCM' }).setIssuedAt().setExpirationTime(`${life}s`).encrypt(key())
    return done('yes', [setCookie(request, PASS, pass, life, 'Strict')])
  }

  // ---- Uploading ----
  function readUpload(sent) {
    const { name, repo, message, about, files } = sent
    const list = files && typeof files === 'object' ? Object.entries(files) : []
    const fine = (repo ? REPO.test(repo) : NAME.test(name ?? '') && !/^\.+$/.test(name)) && typeof message === 'string' && message.length <= 200 && typeof about === 'string' && about.length <= 350
      && list.length > 0 && list.length <= 200 && list.every(([path, text]) => PATH.test(path) && path.length <= 160 && typeof text === 'string')
    if (!fine) throw new Refusal(400, 'That isn’t a project we can upload.')
    return { ...sent, list, gone: (Array.isArray(sent.gone) ? sent.gone : []).filter(p => typeof p === 'string' && PATH.test(p) && !(p in files)).slice(0, 300) }
  }

  async function makeRepository(token, login, { name, about, isPrivate }) {
    const { status, data } = await call(token, 'POST', '/user/repos', { name, description: about, private: isPrivate !== false, auto_init: true }, [403, 422])
    if (status === 201) return data
    if (status === 403) throw new Refusal(403, 'GitHub didn’t let CodeSage make a repository. Connect again, and allow it for your own account.')
    const taken = JSON.stringify(data?.errors ?? '').includes('already exists')
    throw new Refusal(409, taken ? `You already have a repository called ${name}. Pick another name, so nothing in it gets lost.` : 'GitHub doesn’t accept that name. Try another one.')
  }

  /** A new repository needs a moment until its first commit is there. */
  async function lastCommit(token, repo, branch) {
    for (let i = 0; ; i++) {
      const { status, data } = await call(token, 'GET', `/repos/${repo}/git/ref/heads/${encodeURIComponent(branch)}`, undefined, [404, 409])
      if (status === 200) return data.object.sha
      if (i === 5) throw new Error('The branch never appeared')
      await new Promise(r => setTimeout(r, 300 * 2 ** i))
    }
  }

  async function upload(request) {
    const pass = await passOf(request)
    if (!pass) throw disconnected(request)
    const { token, login } = pass
    const work = readUpload(await readJson(request))
    let repo = work.repo
    try {
      let found
      if (repo) {
        const { status, data } = await call(token, 'GET', `/repos/${repo}`, undefined, [403, 404])
        if (status !== 200 || !data.permissions?.push) throw new Refusal(404, `CodeSage can’t reach ${repo}. If you renamed or deleted it, upload to a new repository.`, undefined, { lost: true })
        found = data
      } else found = await makeRepository(token, login, work)
      repo = found.full_name
      const parent = await lastCommit(token, repo, found.default_branch)
      const { data: before } = await call(token, 'GET', `/repos/${repo}/git/commits/${parent}`)
      const { data: tree } = await call(token, 'GET', `/repos/${repo}/git/trees/${before.tree.sha}?recursive=1`)
      const there = new Set(tree.tree.map(t => t.path))
      const { data: after } = await call(token, 'POST', `/repos/${repo}/git/trees`, {
        base_tree: before.tree.sha,
        tree: [
          ...work.list.map(([path, content]) => ({ path, mode: '100644', type: 'blob', content })),
          ...work.gone.filter(path => there.has(path)).map(path => ({ path, mode: '100644', type: 'blob', sha: null })),
        ],
      })
      const same = after.sha === before.tree.sha
      if (!same) {
        const { data: commit } = await call(token, 'POST', `/repos/${repo}/git/commits`, { message: work.message, tree: after.sha, parents: [parent] })
        // Without force, so a change they made on GitHub at the same moment can't be lost.
        await call(token, 'PATCH', `/repos/${repo}/git/refs/heads/${encodeURIComponent(found.default_branch)}`, { sha: commit.sha, force: false })
      }
      return reply({ repo, same })
    } catch (error) {
      if (error instanceof Refusal) throw error
      if (error.github === 401) throw disconnected(request)
      console.error(error)
      // Once it's made, the next try should fill this repository rather than make another.
      throw new Refusal(502, repo ? `GitHub stopped half-way. Your repository ${repo} is there, but the files may be missing. Try again.` : 'GitHub isn’t answering as it should. Try again in a moment.', undefined, repo && { repo })
    }
  }

  const only = handler => guard(request => {
    if (!ready) throw new Refusal(404, 'GitHub isn’t set up here.')
    return handler(request)
  })

  return {
    async GET(request) {
      const params = new URL(request.url).searchParams
      const line = params.get('go')
      // The way to GitHub and back. The browser follows these itself, so they can't be fetched.
      if (ready && PROJECT.test(line ?? '')) return go(request, line)
      if (ready && params.has('state')) return back(request, params).catch(error => { console.error(error); return redirect('/?github=trouble') })
      return only(async () => { const pass = await passOf(request); return reply({ login: pass?.login ?? null }) })(request)
    },
    POST: only(upload),
    /** Forgets the learner's key here, and tells GitHub that it's no longer good. */
    DELETE: only(async request => {
      const pass = await passOf(request)
      if (pass) {
        await fetch(`${api}/applications/${clientId}/token`, {
          method: 'DELETE', body: JSON.stringify({ access_token: pass.token }),
          headers: { accept: 'application/vnd.github+json', authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`, 'content-type': 'application/json', 'user-agent': 'CodeSage' },
        }).catch(error => console.error(error))
      }
      return reply({ login: null }, 200, forget(request))
    }),
  }
}
