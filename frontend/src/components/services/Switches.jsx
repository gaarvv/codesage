import '../../styles/services.css'

const STATES = [['on', 'on'], ['slow', 'slow'], ['off', 'off']]
const EMPTY = ['empty', 'lose its data'] // It's on again right after that.

/** A switch for each service, to see what happens to the others. `loses` are those that can lose what's in their database. */
export default function Switches({ states, loses = [], onFlip }) {
  return (
    <div className="switches" role="group" aria-label="Switch a service off, or make it slow">
      {Object.entries(states).map(([name, state]) => (
        <label key={name} className="switch" data-state={state}>
          {name}
          <select value={state} onChange={e => onFlip(name, e.target.value)}>{(loses.includes(name) ? [...STATES, EMPTY] : STATES).map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select>
        </label>
      ))}
    </div>
  )
}
