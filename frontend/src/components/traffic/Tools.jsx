import { isJoined, nameOf, ofKind, partOf } from '../../traffic/drawing.js'
import { number } from '../../traffic/goals.js'
import { can, mayJoin, PARTS, price } from '../../traffic/parts.js'
import { Check } from '../Icons.jsx'

/** What can be added, and what it costs. */
export function Shop({ kinds, drawing, onAdd, full, closed }) {
  const missing = kind => kind === 'copy' && !drawing.parts.some(p => p.kind === 'database') && 'Add a database first'
  return (
    <ul className="sys-shop">
      {kinds.map(kind => {
        const { name, about, price: cost } = PARTS[kind]
        const no = full ? 'No more room' : missing(kind)
        return <li key={kind}><button onClick={() => onAdd(kind)} disabled={closed || Boolean(no)}><b>{name}</b><span>{no || about}</span><span className="sys-price">${cost} a month</span></button></li>
      })}
    </ul>
  )
}

/** One setting. All choices are there to see, as each of them has a price or a drawback. */
const Setting = ({ part, id, setting, onChange }) => (
  <fieldset className="sys-setting">
    <legend>{setting.name}</legend>
    <div>{setting.choices.map(([value, name]) => <label key={value} data-on={part[id] === value || undefined}><input type="radio" name={`${part.id}-${id}`} checked={part[id] === value} onChange={() => onChange(id, value)} />{name}</label>)}</div>
  </fieldset>
)

/** Everything about one part: what it can do, its settings, and who it talks to. */
export function Inspector({ id, drawing, scene, onChange, onJoin, onRemove, onBreak, onPoint, onClose, fixed }) {
  const part = partOf(drawing, id)
  const { about, settings = {}, one } = PARTS[part.kind]
  const name = nameOf(drawing, id, scene)
  const others = drawing.parts.filter(p => mayJoin(part.kind, p.kind))
  const sources = part.of ? ofKind(drawing, 'database').map(d => [d.id, nameOf(drawing, d.id)]) : []
  const cost = price(part, drawing.parts)
  const limit = can(part, drawing.parts, scene)
  return (
    <div className="inspector" role="group" aria-label={name}>
      <div className="inspector-head">
        <h3>{name}</h3>
        <p>{about}{Number.isFinite(limit) && `. It can do ${number(limit)} a second${part.kind === 'outside' ? '' : `, for $${number(cost)} a month`}`}{sources.length === 1 && `. It copies ${sources[0][1]}`}.</p>
        <button className="btn btn-quiet" onClick={onClose}>Done</button>
      </div>
      {Object.entries(settings).map(([key, s]) => <Setting key={key} part={part} id={key} setting={s} onChange={(k, v) => onChange(id, k, v)} />)}
      {sources.length > 1 && <Setting part={part} id="of" setting={{ name: 'Which one does it copy?', choices: sources }} onChange={(k, v) => onChange(id, k, v)} />}
      {others.length > 0 && (
        <fieldset className="sys-setting">
          <legend>{part.kind === 'people' ? 'People know one address. Which one?' : one ? 'Where does it pass on what it doesn’t have?' : 'What does it turn to?'}</legend>
          <div>
            {others.map(p => (
              <label key={p.id} data-on={isJoined(drawing, id, p.id) || undefined} onPointerEnter={() => onPoint(p.id)} onPointerLeave={() => onPoint(null)}>
                <input type="checkbox" checked={isJoined(drawing, id, p.id)} onChange={() => onJoin(id, p.id)} onFocus={() => onPoint(p.id)} onBlur={() => onPoint(null)} />
                {isJoined(drawing, id, p.id) && <Check size={18} />}{nameOf(drawing, p.id, scene)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {!fixed && (
        <div className="inspector-end">
          {onBreak && <button className="btn btn-quiet" onClick={() => onBreak(id)}>Break it at 19:35</button>}
          <button className="btn btn-quiet" onClick={() => onRemove(id)}>Take it out</button>
        </div>
      )}
    </div>
  )
}
