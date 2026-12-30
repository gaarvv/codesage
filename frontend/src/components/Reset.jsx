import { useState } from 'react'
import { Again } from './Icons.jsx'

/**
 * In the top right corner of the code. It doesn't ask first, because the same button then brings your code back.
 * `value` is what's there now. It's `fresh` as long as nobody has changed anything. Give it a `key` for each file.
 */
export default function Reset({ value, fresh, onReset, onBack }) {
  const [kept, setKept] = useState()
  const back = fresh && kept !== undefined
  const press = () => {
    setKept(back ? undefined : value)
    if (back) onBack(kept)
    else onReset()
  }
  return (
    <button type="button" className="reset" onClick={press} disabled={fresh && !back} data-back={back || undefined} title={back ? 'Bring back the code you had before' : fresh ? 'You haven’t changed anything yet' : 'Go back to the code you started with'}>
      <Again size={17} />{back ? 'Undo reset' : 'Reset'}
    </button>
  )
}
