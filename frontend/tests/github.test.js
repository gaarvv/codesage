// The upload, against a GitHub that lives in this file and keeps to the same rules.
import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createGithub } from '../server/github.js'

const SITE = 'https://codesage.test'
const APP = { clientId: 'Iv1.app', clientSecret: 'a-secret', slug: 'codesage' }
const answer = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status })

function fakeGithub() {
  const hub = { repos: {}, codes: { good: 'ghu_ada' }, tokens: { ghu_ada: 'ada' }, installed: true, mayCreate: true, slowRef: 0, breakAt: null, asked: [] }
  const trees = new Map()
  const commits = new Map()
  const save = (map, value) => { const sha = createHash('sha1').update(JSON.stringify(value)).digest('hex'); map.set(sha, value); return sha }
  const treeOf = files => save(trees, Object.fromEntries(Object.entries(files).sort()))
  hub.files = repo => trees.get(commits.get(hub.repos[repo].head).tree)
  hub.log = repo => { const out = []; for (let at = hub.repos[repo].head; at; at = commits.get(at).parents[0]) out.push(commits.get(at).message); return out }
  hub.edit = (repo, files, message) => { const r = hub.repos[repo]; r.head = save(commits, { message, tree: treeOf({ ...hub.files(repo), ...files }), parents: [r.head] }) }
  hub.fetch = async (url, { method = 'GET', headers = {}, body } = {}) => {
    const { hostname, pathname } = new URL(url)
    const sent = body ? JSON.parse(body) : undefined
    hub.asked.push(`${method} ${pathname}`)
    if (hub.breakAt && pathname.includes(hub.breakAt)) return answer(503, { message: 'down' })
    if (hostname === 'github.com') {
      const token = sent.client_secret === APP.clientSecret && sent.client_id === APP.clientId ? hub.codes[sent.code] : undefined
      return answer(200, token ? { access_token: token, expires_in: 28800 } : { error: 'bad_verification_code' })
    }
    if (method === 'DELETE' && pathname === `/applications/${APP.clientId}/token`) { delete hub.tokens[sent.access_token]; return answer(204) }
    const login = hub.tokens[headers.authorization?.replace('Bearer ', '')]
    if (!login) return answer(401, { message: 'Bad credentials' })
    if (pathname === '/user') return answer(200, { login })
    if (pathname === '/user/installations') return answer(200, { installations: hub.installed ? [{ app_slug: 'codesage', account: { login } }] : [] })
    if (pathname === '/user/repos') {
      if (!hub.mayCreate) return answer(403, { message: 'Resource not accessible by integration' })
      const full = `${login}/${sent.name}`
      if (hub.repos[full]) return answer(422, { message: 'Repository creation failed.', errors: [{ message: 'name already exists on this account' }] })
      hub.repos[full] = { full_name: full, default_branch: 'main', private: sent.private, description: sent.description, permissions: { push: true }, head: save(commits, { message: 'Initial commit', tree: treeOf({ 'README.md': `# ${sent.name}` }), parents: [] }) }
      return answer(201, hub.repos[full])
    }
    const [, owner, name, rest = ''] = pathname.match(/^\/repos\/([^/]+)\/([^/]+)(?:\/(.*))?$/) ?? []
    const repo = hub.repos[`${owner}/${name}`]
    if (!repo) return answer(404, { message: 'Not Found' })
    if (!rest) return answer(200, repo)
    if (rest === 'git/ref/heads/main') return hub.slowRef-- > 0 ? answer(409, { message: 'Git Repository is empty.' }) : answer(200, { object: { sha: repo.head } })
    if (method === 'GET' && rest.startsWith('git/commits/')) return answer(200, { sha: repo.head, tree: { sha: commits.get(rest.split('/')[2]).tree } })
    if (method === 'GET' && rest.startsWith('git/trees/')) return answer(200, { tree: Object.keys(trees.get(rest.split('/')[2])).map(path => ({ path })) })
    if (rest === 'git/trees') {
      const files = { ...trees.get(sent.base_tree) }
      for (const f of sent.tree) {
        if (f.sha === null) { if (!(f.path in files)) return answer(422, { message: 'GitRPC::BadObjectState' }); delete files[f.path] } else files[f.path] = f.content
      }
      return answer(201, { sha: treeOf(files) })
    }
    if (rest === 'git/commits') return answer(201, { sha: save(commits, { message: sent.message, tree: sent.tree, parents: sent.parents }) })
    if (method === 'PATCH' && rest === 'git/refs/heads/main') {
      if (commits.get(sent.sha).parents[0] !== repo.head && !sent.force) return answer(422, { message: 'Update is not a fast forward' })
      repo.head = sent.sha
      return answer(200, {})
    }
    return answer(404, { message: 'Not Found' })
  }
  return hub
}

let hub, api
beforeEach(() => { hub = fakeGithub(); api = createGithub({ ...APP, fetch: hub.fetch }); vi.spyOn(console, 'error').mockImplementation(() => {}) })

function browser() {
  const jar = {}
  const send = async (method, query = '', body, headers = {}) => {
    const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ')
    const res = await api[method](new Request(`${SITE}/api/github${query}`, { method, body: body && JSON.stringify(body), headers: { ...(body && { 'content-type': 'application/json' }), ...(cookie && { cookie }), ...headers } }))
    for (const c of res.headers.getSetCookie()) { const [, k, v] = c.match(/^(\w+)=([^;]*)/); if (v) jar[k] = v; else delete jar[k] }
    return { status: res.status, to: res.headers.get('location'), set: res.headers.getSetCookie(), data: res.status === 302 ? null : await res.json() }
  }
  const connect = async () => {
    const { to } = await send('GET', '?go=spring')
    return send('GET', `?code=good&state=${new URL(to).searchParams.get('state')}`)
  }
  return { jar, send, connect }
}
const work = more => ({ name: 'ticket-office', about: 'Sells tickets.', message: 'Module 1: Fares', isPrivate: true, files: { 'README.md': '# Tickets', 'src/Quote.java': 'record Quote() {}' }, ...more })

describe('connecting to GitHub', () => {
  it('goes to GitHub and comes back with an encrypted pass', async () => {
    const { jar, send, connect } = browser()
    expect((await send('GET')).data).toEqual({ login: null })
    const { to, set } = await connect()
    expect(to).toBe('/project/spring?github=yes')
    expect(set.find(c => c.startsWith('codesage_github='))).toMatch(/HttpOnly.*SameSite=Strict.*Max-Age=28800; Secure/)
    expect(jar.codesage_github).not.toContain('ghu_ada')
    expect(jar.codesage_github_state).toBeUndefined()
    expect((await send('GET')).data).toEqual({ login: 'ada' })
  })

  it('refuses to come back for somebody else’s start', async () => {
    const { jar, send } = browser()
    expect((await send('GET', '?code=good&state=spring.made-up')).to).toBe('/?github=stale')
    await send('GET', '?go=spring')
    expect((await send('GET', '?code=good&state=spring.made-up')).to).toBe('/?github=stale')
    expect(jar.codesage_github).toBeUndefined()
  })

  it('asks for the app to be installed, once', async () => {
    hub.installed = false
    const { send, connect } = browser()
    const { to } = await connect()
    expect(to).toMatch(/^https:\/\/github\.com\/apps\/codesage\/installations\/new\?state=spring\./)
    const state = new URL(to).searchParams.get('state')
    expect((await send('GET', `?code=good&installation_id=7&state=${state}`)).to).toBe('/project/spring?github=no')
    const again = await connect()
    hub.installed = true
    expect((await send('GET', `?code=good&installation_id=7&state=${new URL(again.to).searchParams.get('state')}`)).to).toBe('/project/spring?github=yes')
  })

  it('copes with a no, a wrong code and a GitHub that’s down', async () => {
    const { send } = browser()
    const start = async () => new URL((await send('GET', '?go=node')).to).searchParams.get('state')
    expect((await send('GET', `?error=access_denied&state=${await start()}`)).to).toBe('/project/node?github=no')
    expect((await send('GET', `?code=used&state=${await start()}`)).to).toBe('/project/node?github=no')
    hub.breakAt = '/user'
    expect((await send('GET', `?code=good&state=${await start()}`)).to).toBe('/?github=trouble')
  })

  it('only goes back to a page of ours', async () => {
    const { send } = browser()
    const module = new URL((await send('GET', '?go=design-m1')).to).searchParams.get('state')
    expect((await send('GET', `?error=access_denied&state=${module}`)).to).toBe('/project/design-m1?github=no')
    for (const bad of ['//evil.example', 'https://evil.example', '../x', 'design-m1/../x', 'design-m123', '']) expect((await send('GET', `?go=${encodeURIComponent(bad)}`)).status).toBe(200)
  })

  it('forgets the key on both sides', async () => {
    const { jar, send, connect } = browser()
    await connect()
    await send('DELETE')
    expect(jar.codesage_github).toBeUndefined()
    expect(hub.tokens).toEqual({})
  })

  it('doesn’t trust a pass made with another secret', async () => {
    const { send, connect } = browser()
    await connect()
    api = createGithub({ ...APP, clientSecret: 'another', fetch: hub.fetch })
    expect((await send('GET')).data).toEqual({ login: null })
    expect((await send('POST', '', work())).status).toBe(401)
  })

  it('is off until it’s set up', async () => {
    api = createGithub({ fetch: hub.fetch })
    const { send } = browser()
    expect((await send('GET', '?go=spring')).status).toBe(404)
    expect((await send('POST', '', work())).status).toBe(404)
  })
})

describe('uploading a project', () => {
  it('makes a repository with the files in it', async () => {
    const { send, connect } = browser()
    await connect()
    hub.slowRef = 2 // GitHub needs a moment for the first commit.
    const { status, data } = await send('POST', '', work())
    expect([status, data]).toEqual([200, { repo: 'ada/ticket-office', same: false }])
    expect(hub.repos['ada/ticket-office']).toMatchObject({ private: true, description: 'Sells tickets.' })
    expect(hub.files('ada/ticket-office')).toEqual({ 'README.md': '# Tickets', 'src/Quote.java': 'record Quote() {}' })
    expect(hub.log('ada/ticket-office')).toEqual(['Module 1: Fares', 'Initial commit'])
  })

  it('adds later changes, removes what’s gone and keeps what isn’t ours', async () => {
    const { send, connect } = browser()
    await connect()
    await send('POST', '', work())
    hub.edit('ada/ticket-office', { LICENSE: 'MIT', 'src/Own.java': 'class Own {}' }, 'My own change')
    const second = { repo: 'ada/ticket-office', message: 'Module 2: Trips', files: { 'README.md': '# Tickets 2', 'src/Trip.java': 'class Trip {}' }, gone: ['src/Quote.java', 'src/Never.java', 'README.md'] }
    expect((await send('POST', '', work(second))).data).toEqual({ repo: 'ada/ticket-office', same: false })
    expect(hub.files('ada/ticket-office')).toEqual({ LICENSE: 'MIT', 'README.md': '# Tickets 2', 'src/Own.java': 'class Own {}', 'src/Trip.java': 'class Trip {}' })
    expect((await send('POST', '', work(second))).data.same).toBe(true)
    expect(hub.log('ada/ticket-office')).toEqual(['Module 2: Trips', 'My own change', 'Module 1: Fares', 'Initial commit'])
  })

  it('never writes into a repository that was there already', async () => {
    const { send, connect } = browser()
    await connect()
    await send('POST', '', work())
    const { status, data } = await send('POST', '', work({ files: { 'x.txt': 'x' } }))
    expect(status).toBe(409)
    expect(data.error).toMatch(/already have a repository called ticket-office/)
    expect(hub.files('ada/ticket-office')['x.txt']).toBeUndefined()
  })

  it('says so when the repository is gone', async () => {
    const { send, connect } = browser()
    await connect()
    expect(await send('POST', '', work({ repo: 'ada/deleted' }))).toMatchObject({ status: 404, data: { lost: true } })
  })

  it('remembers a repository that was left half-filled', async () => {
    const { send, connect } = browser()
    await connect()
    hub.breakAt = 'git/trees'
    const broken = await send('POST', '', work())
    expect(broken).toMatchObject({ status: 502, data: { repo: 'ada/ticket-office' } })
    hub.breakAt = null
    expect((await send('POST', '', work({ repo: broken.data.repo }))).status).toBe(200)
    expect(hub.files('ada/ticket-office')['src/Quote.java']).toBeDefined()
  })

  it('asks to connect again when the key has run out, or isn’t allowed to', async () => {
    const { jar, send, connect } = browser()
    await connect()
    hub.mayCreate = false
    expect((await send('POST', '', work())).status).toBe(403)
    delete hub.tokens.ghu_ada
    expect((await send('POST', '', work())).status).toBe(401)
    expect(jar.codesage_github).toBeUndefined()
  })

  it('refuses paths, names and sizes that make no sense', async () => {
    const { send, connect } = browser()
    await connect()
    const bad = [
      { files: { '../x': '' } }, { files: { '/etc/x': '' } }, { files: { '.git/config': '' } }, { files: { '.github/workflows/x.yml': '' } }, { files: { 'a/./b': '' } }, { files: { 'a b': '' } }, { files: {} }, { files: null }, { files: { a: 1 } },
      { files: Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`f${i}`, ''])) }, { name: '..' }, { name: 'a/b' }, { name: '' }, { repo: 'nonsense' }, { repo: '../../x/y' }, { message: 5 }, { about: 'x'.repeat(400) },
    ]
    for (const b of bad) expect((await send('POST', '', work(b))).status, JSON.stringify(b).slice(0, 80)).toBe(400)
    expect(hub.repos).toEqual({})
    expect((await send('POST', '', work({ files: { '.gitignore': 'target/' } }))).status).toBe(200)
  })

  it('can’t be used from another site', async () => {
    const { send, connect } = browser()
    await connect()
    expect((await send('POST', '', work(), { 'sec-fetch-site': 'cross-site' })).status).toBe(403)
    expect((await send('POST', '', work(), { 'content-type': 'text/plain' })).status).toBe(415)
  })
})
