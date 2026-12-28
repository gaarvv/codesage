import '../../styles/services.css'

const STATES = [['on', 'on'], ['slow', 'slow'], ['off', 'off']]

/** A switch for each service, to see what happens to the others. */
export default function Switches({ states, onFlip }) {
  return (
    <div className="switches" role="group" aria-label="Switch a service off, or make it slow">
      {Object.entries(states).map(([name, state]) => (
        <label key={name} className="switch" data-state={state}>
          {name}
          <select value={state} onChange={e => onFlip(name, e.target.value)}>{STATES.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select>
        </label>
      ))}
    </div>
  )
}
