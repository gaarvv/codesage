import { Link } from 'react-router-dom'
import Account from '../components/Account.jsx'
import { CodeBlock } from '../components/Code.jsx'
import { Coin, Flame, Person, Star } from '../components/Icons.jsx'
import LanguageSwitch from '../components/LanguageSwitch.jsx'
import { days } from '../components/You.jsx'
import { ALL_LEVELS, LINES } from '../content/lines.js'
import { useAccount } from '../game/account.js'
import { rankFor, STEPS } from '../game/rules.js'
import { resetLayout, setStep, setTheme, setTyping, summary, toggleSound, useLanguage, useProgress, useStep } from '../game/store.js'
import '../styles/profile.css'

const SAMPLE = `app.get('/trains/:id', async (req, res) => {
  const train = await find(req.params.id)
  if (!train) {
    return res.status(404).json({ error: 'No such train' })
  }
  res.json(train)
})`

/** One of a few answers. `options` are [value, name]. */
function Choice({ label, value, options, onChange }) {
  return (
    <div className="langs" data-light role="group" aria-labelledby={label}>
      {options.map(([v, name]) => <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{name}</button>)}
    </div>
  )
}

function Setting({ id, name, children, control, more }) {
  return (
    <li>
      <div><h3 id={id}>{name}</h3><p>{children}</p></div>
      {control}
      {more}
    </li>
  )
}

/** Who you are, how you like the site, and where your progress is kept. */
export default function Profile() {
  const progress = useProgress()
  const { status, name } = useAccount()
  const { streak, stars } = summary(progress)
  const step = useStep()
  const language = useLanguage()
  const rank = rankFor(progress.xp)
  const dark = (progress.theme ?? document.documentElement.dataset.theme) === 'dark'
  const moved = [progress.split, progress.folded].some(all => Object.values(all ?? {}).some(Boolean))
  const inside = status === 'in'

  return (
    <div className="profile-page">
      <header className="staff-pass">
        <span className="avatar" aria-hidden="true">{inside ? [...name][0].toUpperCase() : <Person size={40} />}</span>
        <div>
          <h1>{inside ? name : 'Your profile'}</h1>
          <p>{rank.name}, {progress.xp} XP</p>
        </div>
        <ul>
          <li><Flame size={24} />{days(streak)} in a row</li>
          <li><Star size={22} filled />{stars} of {ALL_LEVELS.length * 3} stars</li>
          <li><Coin size={22} />{progress.coins} coins</li>
        </ul>
        <Link to="/logbook">Scores and stamps are in your logbook</Link>
        <span className="staff-lines" aria-hidden="true">{LINES.map(l => <i key={l.id} data-line={l.id} />)}</span>
      </header>

      <section aria-labelledby="settings">
        <h2 id="settings">Settings</h2>
        <p className="quiet">These stay on this device, so your phone can have its own.</p>
        <ul className="settings">
          <Setting
            id="set-step" name="Tab size" control={<Choice label="set-step" value={step} options={STEPS.map(n => [n, `${n} spaces`])} onChange={setStep} />}
            more={<div className="settings-sample"><CodeBlock kind="node">{SAMPLE}</CodeBlock></div>}
          >How far one press of Tab goes in. All code on the site follows it: your own, the examples, the tiles and Sage’s answers.</Setting>
          <Setting id="set-typing" name="How you answer" control={<Choice label="set-typing" value={progress.typing ?? true} options={[[true, 'Write code'], [false, 'Tiles']]} onChange={setTyping} />}>Write the code yourself, or drag tiles into the gaps. Every lesson has both.</Setting>
          <Setting id="set-language" name="Language in system design" control={<LanguageSwitch language={language} light />}>Each language keeps its own code, so you can change it whenever you like.</Setting>
          <Setting id="set-theme" name="Theme" control={<Choice label="set-theme" value={dark ? 'dark' : 'light'} options={[['light', 'Light'], ['dark', 'Dark']]} onChange={setTheme} />}>Dark is easier on the eyes at night.</Setting>
          <Setting id="set-sound" name="Sound" control={<Choice label="set-sound" value={progress.sound} options={[[true, 'On'], [false, 'Off']]} onChange={on => on !== progress.sound && toggleSound()} />}>Bells and whistles when you run code, drop a tile or finish a stop.</Setting>
          <Setting id="set-layout" name="Page layout" control={<button className="btn btn-quiet" disabled={!moved} onClick={resetLayout}>{moved ? 'Back to the usual layout' : 'This is the usual layout'}</button>}>On a lesson, drag the bars between the parts to resize them, or fold a part away.</Setting>
        </ul>
      </section>

      <Account />
    </div>
  )
}
