import { Link } from 'react-router-dom'
import { GAMES } from '../content/games.js'
import { useProgress } from '../game/store.js'

// Ink drawings for the tickets: signals, a loop of track, and loose carriages.
const ART = {
  switch: <>
    <path d="M0 52h96c36 0 44-40 84-40h100M96 52h184M96 52c36 0 44 40 84 40h100" strokeWidth="9" />
    <rect x="22" y="30" width="58" height="36" rx="8" fill="#10231f" /><path d="M32 41h10M48 41h10M64 41h6" stroke="#fff" strokeWidth="7" />
    <circle cx="96" cy="52" r="10" fill="#fff" strokeWidth="5" /><circle cx="252" cy="12" r="8" fill="#fff" strokeWidth="5" /><circle cx="252" cy="52" r="8" fill="#fff" strokeWidth="5" /><circle cx="252" cy="92" r="8" fill="#fff" strokeWidth="5" />
  </>,
  rush: <>
    {[0, 1, 2].map(i => <g key={i} transform={`translate(${20 + i * 88} 4)`}><path d="M26 58v42" strokeWidth="6" /><rect x="2" width="48" height="64" rx="22" fill="#10231f" /><circle cx="26" cy="19" r="9" fill={i === 0 ? '#ff5a45' : '#4b5c57'} stroke="none" /><circle cx="26" cy="44" r="9" fill={i === 2 ? '#3ddc84' : i === 1 ? '#f5b301' : '#4b5c57'} stroke="none" /></g>)}
    <path d="M0 100h280" strokeWidth="6" />
  </>,
  loop: <g transform="translate(0 8)">
    <path d="M0 86h110c60 0 78-20 78-42S170 8 146 8s-42 14-42 36 18 42 78 42h98" strokeWidth="11" />
    {[[34, 86], [146, 8], [246, 86]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="9" fill="#fff" strokeWidth="5" />)}
  </g>,
  yard: <>
    <path d="M0 92h280" strokeWidth="6" />
    <path d="M4 80V48c0-10 8-14 16-14h40c14 0 26 18 26 34v12z" fill="#10231f" />
    <path d="M54 44h8c6 2 10 9 12 16H54z" fill="#fff" stroke="none" />
    <rect x="98" y="40" width="70" height="40" rx="7" fill="#10231f" />
    <rect x="192" y="30" width="70" height="40" rx="7" fill="none" strokeWidth="5" transform="rotate(-9 227 50)" />
  </>,
}

export default function Arcade() {
  const { best } = useProgress()
  return (
    <div className="arcade">
      <h1>Arcade</h1>
      <p className="lede">Quick games for practice between stops. Each run earns up to 30 XP.</p>
      <ul className="arcade-list">
        {GAMES.map(g => (
          <li key={g.id}>
            <Link to={`/arcade/${g.id}`} className={`ticket ticket-${g.id}`}>
              <svg className="ticket-art" viewBox="0 0 280 104" preserveAspectRatio="xMinYMid meet" fill="none" stroke="#10231f" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ART[g.id]}</svg>
              <b>{g.name}</b>
              <span>{g.long}</span>
              <small>{best[g.id] ? `Your best: ${best[g.id].toLocaleString('en')} ${g.unit}` : 'Not played yet'}</small>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
