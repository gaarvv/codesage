import { useState } from 'react'
import Diagram from './Diagram.jsx'
import '../styles/design.css'

const method = (name, ...params) => ({ name, params })
const secret = name => ({ name, hidden: true })
/** The car park of the first module, without its tickets, so that it fits on a phone. */
const PARK = {
  classes: [
    { name: 'CarPark', kind: 'class', fields: [secret('places'), secret('prices')], methods: [method('enter', 'plate'), method('leave', 'ticket')] },
    { name: 'Prices', kind: 'interface', fields: [], methods: [method('priceFor', 'from', 'to')] },
    { name: 'HourlyPrices', kind: 'class', fields: [], methods: [method('priceFor', 'from', 'to')] },
    { name: 'EveningPrices', kind: 'class', fields: [secret('usual')], methods: [method('priceFor', 'from', 'to')] },
  ],
  links: [
    { from: 'CarPark', to: 'Prices', type: 'has' },
    { from: 'HourlyPrices', to: 'Prices', type: 'is' }, { from: 'EveningPrices', to: 'Prices', type: 'is' },
  ],
}
const OURS = ['EveningPrices']
const OWN = PARK.classes.map(c => c.name).filter(name => !OURS.includes(name))
const FITS = { EveningPrices: 'ok' }

/** What makes system design different, on the home page: a class that turns up uninvited. */
export default function RuleDemo() {
  const [changed, setChanged] = useState(false)
  return (
    <div className="demo">
      <Diagram model={PARK} extra={OURS} show={changed ? undefined : OWN} marks={changed ? FITS : undefined} />
      <div className="demo-end" role="status">
        {changed
          ? <div className="rule-card"><h3>The rules just changed</h3><p>Whoever arrives after six in the evening pays €3.00, however long they stay. Our new class does the sums, and the car park didn’t have to change at all.</p></div>
          : <p>The car park is finished, and it works. Then the station manager has an idea.</p>}
      </div>
      <button className="btn btn-line" onClick={() => setChanged(!changed)}>{changed ? 'Back to the old rules' : 'Change the rules'}</button>
    </div>
  )
}
