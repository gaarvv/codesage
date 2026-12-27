import { Rich } from './Bits.jsx'
import { Check, Cross } from './Icons.jsx'

/** How the learner's code gets on with our class. `untouched` means that they hadn't seen it yet. */
const COPES = {
  untouched: 'Your code copes already, and you didn’t change a thing. That’s what a good design feels like.',
  ok: 'Your code copes with it.',
  no: 'Your code doesn’t cope with it yet. That’s the most interesting part of the job, and it’s worth 25 points.',
}
/** For a drawing, nothing new has to be read. It’s the evening that’s different. */
const DRAWN = {
  untouched: 'Your drawing copes already, and you didn’t change a thing.',
  ok: 'Your drawing copes with it.',
  no: 'Your drawing doesn’t cope with it yet. That’s the most interesting part of the job, and it’s worth 25 points.',
}

/** The yellow card. It turns up when the build works, together with a class that the learner's code has never seen. */
export default function NewRule({ rule, copes, drawn, onRead }) {
  return (
    <section className="rule-card" aria-labelledby="new-rule">
      <h2 id="new-rule">The rules just changed</h2>
      <p><Rich>{rule.story}</Rich></p>
      {copes && <p className="rule-end">{copes === 'no' ? <Cross size={22} /> : <Check size={22} />}{(drawn ? DRAWN : COPES)[copes]}</p>}
      {onRead && <button className="btn" onClick={onRead}>Read our class</button>}
    </section>
  )
}
