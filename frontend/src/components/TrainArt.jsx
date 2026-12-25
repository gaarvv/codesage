import { liveryById } from '../content/depot.js'

// Everything stands on rails at y = 0 and faces right. Coupled end to end.
const Wheel = ({ x, r = 8, y = -r }) => (
  <g transform={`translate(${x} ${y})`}><g className="wheel"><circle r={r} fill="#1a1f2b" /><circle r={r * 0.55} fill="#c8ced8" /><path d={`M0 ${-r * 0.9}V${r * 0.9}M${-r * 0.9} 0H${r * 0.9}`} stroke="#1a1f2b" strokeWidth={r * 0.18} /></g></g>
)
const GLASS = '#cfeaf5'

const Puffer = ({ l }) => (
  <g>
    <rect x="4" y="-22" width="104" height="8" rx="2" fill="#1a1f2b" />
    <rect x="42" y="-46" width="58" height="26" rx="9" fill={l.body} /><rect x="42" y="-37" width="58" height="5" fill={l.stripe} />
    <rect x="6" y="-62" width="36" height="42" rx="4" fill={l.body} /><rect x="13" y="-54" width="22" height="16" rx="3" fill={GLASS} /><rect x="2" y="-68" width="45" height="8" rx="4" fill={l.roof} />
    <path d="M80-46V-60H76V-66H94V-60H90V-46Z" fill={l.roof} /><rect x="58" y="-54" width="12" height="9" rx="4" fill="#e9b949" />
    <circle cx="103" cy="-32" r="6" fill="#ffe28a" /><path d="M106-16 118-4H100Z" fill="#8b2f22" />
    <Wheel x={22} r={10} /><Wheel x={50} r={10} /><Wheel x={77} r={10} /><path d="M22-10H77" stroke="#c8ced8" strokeWidth="4" strokeLinecap="round" />
  </g>
)
const Railcar = ({ l }) => (
  <g>
    <path d="M4-14V-50A8 8 0 0 1 12-58H88C106-58 118-40 120-14Z" fill={l.body} /><path d="M4-28H118L120-14H4Z" fill={l.stripe} /><path d="M10-58H88C94-58 99-56 103-53H8Z" fill={l.roof} />
    {[14, 36, 58].map(x => <rect key={x} x={x} y="-48" width="16" height="15" rx="3" fill={GLASS} />)}<path d="M82-48H94C101-46 106-40 109-33H82Z" fill={GLASS} />
    <circle cx="113" cy="-21" r="4" fill="#ffe28a" /><Wheel x={24} /><Wheel x={42} /><Wheel x={82} /><Wheel x={100} />
  </g>
)
const Arrow = ({ l }) => (
  <g>
    <path d="M4-14V-54A6 6 0 0 1 10-60H74C104-60 124-40 128-14Z" fill={l.body} /><path d="M34-50H78C96-48 108-40 116-30H34ZM34-26H118L120-20H34Z" fill={l.stripe} opacity="0.95" /><path d="M40-45H80C92-44 101-39 108-33H40Z" fill={l.body} />
    <rect x="10" y="-52" width="18" height="16" rx="3" fill={GLASS} /><path d="M4-60H60L52-66H10Z" fill={l.roof} /><path d="M70-60 74-68H88L86-58Z" fill={l.roof} />
    <circle cx="121" cy="-25" r="4.500" fill="#ffe28a" /><Wheel x={20} r={7} /><Wheel x={46} r={11} /><Wheel x={74} r={11} /><Wheel x={102} r={7} /><path d="M46-11H74" stroke="#c8ced8" strokeWidth="4" strokeLinecap="round" />
  </g>
)
const Bullet = ({ l }) => (
  <g>
    <path d="M4-12V-54H76C112-54 142-28 152-12Z" fill={l.body} /><path d="M4-24H138C144-20 149-16 152-12H4Z" fill={l.stripe} /><path d="M4-54H76C84-54 92-53 99-50L4-49Z" fill={l.roof} />
    {[12, 30, 48].map(x => <rect key={x} x={x} y="-44" width="12" height="12" rx="3" fill={GLASS} />)}<path d="M84-46C98-44 110-38 119-31H92C87-31 84-34 84-38Z" fill={GLASS} />
    <path d="M136-19 146-17" stroke="#ffe28a" strokeWidth="4" strokeLinecap="round" /><Wheel x={22} r={6} /><Wheel x={38} r={6} /><Wheel x={92} r={6} /><Wheel x={108} r={6} />
  </g>
)
const Carriage = ({ l, sleek }) => (
  <g>
    <path d="M-8-14H4M92-14H100" stroke="#1a1f2b" strokeWidth="4" /><rect x="2" y={sleek ? -54 : -52} width="92" height={sleek ? 42 : 38} rx={sleek ? 3 : 5} fill={l.body} /><rect x="2" y="-26" width="92" height={sleek ? 14 : 7} fill={l.stripe} /><path d={sleek ? 'M2-54H94V-49H2Z' : 'M0-50C2-58 8-60 14-60H82C88-60 94-58 96-50Z'} fill={l.roof} />
    {[10, 31, 52, 73].map(x => <rect key={x} x={x} y="-45" width="14" height="14" rx="3" fill={GLASS} />)}
    <Wheel x={20} r={sleek ? 6 : 8} /><Wheel x={76} r={sleek ? 6 : 8} />
  </g>
)
const DRAW = { puffer: [Puffer, 120], railcar: [Railcar, 122], arrow: [Arrow, 130], bullet: [Bullet, 154] }

/** The train, as an SVG group with its back at x = 0. Use trainLength for its size. */
export function TrainGroup({ engine = 'puffer', livery, cars = 1 }) {
  const l = liveryById(livery)
  const [Engine] = DRAW[engine] ?? DRAW.puffer
  const steam = engine === 'puffer' || engine === 'arrow'
  return (
    <g className="train-art">
      {Array.from({ length: cars }, (_, i) => <g key={i} transform={`translate(${i * 98} 0)`}><Carriage l={l} sleek={engine === 'bullet'} /></g>)}
      <g transform={`translate(${cars * 98} 0)`}>
        {steam && <g className="steam" transform={`translate(${engine === 'puffer' ? 85 : 79} -72)`}><circle r="7" /><circle r="9" /><circle r="11" /></g>}
        <Engine l={l} />
      </g>
    </g>
  )
}
export const trainLength = ({ engine = 'puffer', cars = 1 }) => cars * 98 + (DRAW[engine] ?? DRAW.puffer)[1]

export default function TrainArt({ train, className = '', label }) {
  const w = trainLength(train)
  return <svg className={`train-svg ${className}`} viewBox={`-4 -100 ${w + 8} 102`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}><TrainGroup {...train} /></svg>
}
