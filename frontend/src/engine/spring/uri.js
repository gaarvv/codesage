// java.net.URI: takes an address apart, and refuses what Java refuses.
import { Native } from '../java/values.js'

const PARTS = /^(?:([^:/?#]+):)?(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/s
const ILLEGAL = /[\x00-\x20"<>\\^`{|}\x7f]|%(?![0-9a-fA-F]{2})/
const LABEL = '[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?'
const HOST = new RegExp(`^(?:(?:${LABEL}\\.)*[a-zA-Z](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\\.?|\\d{1,3}(?:\\.\\d{1,3}){3}|\\[[0-9a-fA-F:.]+\\])$`)

const plain = text => { try { return text && decodeURIComponent(text) } catch { return text } }

export function installAddresses(rt) {
  function create(text) {
    if (text === null) rt.raise('NullPointerException', 'There is no address, because this is null')
    const refuse = (why, at) => rt.raise('IllegalArgumentException', `${why} at index ${at}: ${text}`)
    const bad = ILLEGAL.exec(text)
    if (bad) refuse('Illegal character in the address', bad.index)
    const [, scheme = null, authority = null, path, query = null, fragment = null] = PARTS.exec(text)
    if (text.startsWith(':')) refuse('Expected scheme name', 0)
    if (scheme !== null && !/^[a-zA-Z][a-zA-Z0-9+.-]*$/.test(scheme)) refuse('Illegal character in scheme name', scheme.search(/[^a-zA-Z0-9+.-]|^[^a-zA-Z]/))
    if (scheme !== null && text.length === scheme.length + 1) refuse('Expected scheme-specific part', text.length)
    if (authority === '' && path === '') refuse('Expected authority', text.length)
    const [, user = null, host, port] = /^(?:([^@]*)@)?(.*?)(?::(\d*))?$/.exec(authority ?? '')
    const known = HOST.test(host)
    const opaque = scheme !== null && authority === null && !path.startsWith('/')
    return new Native('URI', { text, scheme, authority: authority || null, user: known ? user : null, host: known ? host : null, port: known && port ? Number(port) : -1, path: opaque ? null : plain(path), query: opaque ? null : plain(query), fragment: plain(fragment) })
  }
  rt.extraStatics.URI = { create }
  rt.extraMethods.URI = {
    getScheme: u => u.scheme, getHost: u => u.host, getPort: u => u.port, getPath: u => u.path, getQuery: u => u.query, getFragment: u => u.fragment, getAuthority: u => u.authority, getUserInfo: u => u.user,
    isAbsolute: u => u.scheme !== null, toASCIIString: u => u.text,
  }
}
