// Cloudflare Turnstile: shows the tutor server that a person is asking, not a program.
import { TURNSTILE_SITE_KEY } from '../config.js'

/** Cloudflare's script loads only when someone asks Sage, not for every visitor. */
let script
const load = () => (script ??= new Promise((resolve, reject) => {
  const tag = Object.assign(document.createElement('script'), { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', async: true, onload: () => resolve(window.turnstile) })
  tag.onerror = () => { script = null; tag.remove(); reject(new Error('Turnstile didn’t load')) }
  document.head.append(tag)
}))

/**
 * A token for one question. Most people see nothing. If Cloudflare isn't sure,
 * a tick box appears in `box`, and `onShow` hears when it comes and goes.
 */
export async function proveHuman({ box, onShow }) {
  if (!TURNSTILE_SITE_KEY) return ''
  const turnstile = await load()
  let id
  try {
    return await new Promise((resolve, reject) => {
      const fail = code => { reject(new Error(`Turnstile: ${code}`)); return true }
      id = turnstile.render(box, {
        sitekey: TURNSTILE_SITE_KEY,
        action: 'sage',
        appearance: 'interaction-only',
        theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
        language: 'en',
        size: box.parentElement.clientWidth < 300 ? 'compact' : 'flexible',
        retry: 'never',
        callback: resolve,
        'before-interactive-callback': () => onShow(true),
        'after-interactive-callback': () => onShow(false),
        'error-callback': fail,
        'timeout-callback': () => fail('timeout'),
        'unsupported-callback': () => fail('unsupported'),
      })
    })
  } finally {
    if (id) turnstile.remove(id)
  }
}
