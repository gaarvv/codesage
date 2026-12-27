import { LANGUAGES } from '../content/language.js'
import { setLanguage } from '../game/store.js'

/** Java or JavaScript, for all of system design. It never asks, as both keep their own code. `light` is for a light background. */
export default function LanguageSwitch({ language, light }) {
  return (
    <div className="langs" data-light={light || undefined} role="group" aria-label="Language">
      {LANGUAGES.map(l => <button key={l.id} type="button" aria-pressed={l.id === language} onClick={() => setLanguage(l.id)}>{l.name}</button>)}
    </div>
  )
}
