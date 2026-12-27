import { REGIONS } from '../content/regions.js'
import { Blossom, Block, Boat, ClockTower, Cloud, House, Lighthouse, Lookout, Oak, Peak, Pine, Semaphore, SignalBox, WaterTower } from './Props.jsx'

// Every scene is 1200 by 420 with the rails at y = 376, and its landmark in the
// middle, so it can be cropped to a wide strip or a tall poster.
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i))

const Harbour = ({ c }) => (
  <>
    <circle cx="880" cy="130" r="66" fill={c.sun} />
    <Cloud x={250} y={96} s={1.1} fill={c.cream} /><Cloud x={1050} y={82} s={0.8} fill={c.cream} /><Cloud x={560} y={64} s={0.7} fill={c.cream} />
    <path d="M0 262V232C70 206 150 200 230 222S390 262 470 262ZM1200 262V196C1130 178 1050 188 980 214S840 262 780 262Z" fill={c.far} />
    <rect y="258" width="1200" height="170" fill={c.mid} />
    <g stroke={c.sky} strokeWidth="4" strokeLinecap="round" opacity="0.55">{range(15, i => <path key={i} d={`M${(i * 173) % 1180} ${276 + ((i * 37) % 76)}h${34 + ((i * 19) % 50)}`} />)}</g>
    <path d="M520 300C540 270 570 262 604 264S672 276 690 300Z" fill={c.near} />
    <Lighthouse x={604} y={270} s={1.25} />
    <Boat x={330} y={312} s={1.05} /><Boat x={900} y={296} s={0.8} hull="#15454f" /><Boat x={130} y={286} s={0.6} sail="#ffd45e" />
    {[[1010, 214], [1062, 200], [1116, 196], [1168, 198]].map(([x, y], i) => <House key={x} x={x} y={y + 8} s={0.8} roof={i % 2 ? c.accent : c.near} />)}
    <rect y="376" width="1200" height="50" fill={c.wall} />
    <g fill={c.wallDark}>{range(16, i => <path key={i} d={`M${14 + i * 76} 426V406a14 14 0 0 1 28 0v20Z`} />)}<rect y="376" width="1200" height="6" /></g>
  </>
)
const Passes = ({ c }) => (
  <>
    <circle cx="450" cy="196" r="60" fill={c.sun} />
    <Cloud x={190} y={90} s={1} /><Cloud x={900} y={70} s={0.9} />
    {[[90, 230, 190], [300, 280, 210], [760, 330, 230], [1000, 260, 210], [1170, 280, 240]].map(([x, w, h]) => <Peak key={x} x={x} y={330} w={w} h={h} fill={c.far} snow="#f4f7ff" />)}
    <Peak x={600} y={350} w={430} h={310} fill={c.mid} />
    <Peak x={230} y={360} w={360} h={200} fill={c.mid} /><Peak x={980} y={360} w={400} h={226} fill={c.mid} />
    <path d="M0 330C120 296 200 306 330 326S560 352 700 326 940 292 1060 312 1170 330 1200 322V426H0Z" fill={c.near} />
    {[[40, .8], [84, 1], [128, .7], [410, .7], [450, .9], [770, .8], [812, 1], [1100, .9], [1144, .7]].map(([x, s]) => <Pine key={x} x={x} y={356} s={s} fill={c.ground} dark={c.ground} />)}
    <rect y="376" width="1200" height="50" fill={c.wall} />
    <g fill={c.ground}>{range(13, i => <path key={i} d={`M${8 + i * 94} 426V416a34 24 0 0 1 68 0v10Z`} />)}</g><rect y="376" width="1200" height="6" fill={c.wallDark} />
  </>
)
const Forest = ({ c }) => (
  <>
    <circle cx="770" cy="142" r="76" fill={c.sun} />
    <Cloud x={280} y={90} s={1.1} /><Cloud x={1040} y={70} s={0.7} />
    <path d="M0 270C140 196 260 206 400 250S700 210 840 220 1080 266 1200 220V426H0Z" fill={c.far} />
    <path d="M0 312C160 262 280 290 420 300S640 252 800 288 1060 316 1200 280V426H0Z" fill={c.mid} />
    {range(17, i => <Pine key={i} x={20 + i * 74} y={330 - ((i * 13) % 22)} s={0.62 + ((i * 7) % 4) * 0.07} fill="#4f935a" dark="#4f935a" />)}
    <Lookout x={600} y={346} s={1.45} wood={c.wall} roof={c.accent} />
    <path d="M0 352C200 334 420 350 620 346S1020 334 1200 350V426H0Z" fill={c.near} />
    {[[50, 1.15], [112, .9], [168, 1.05], [300, .85], [392, 1.1], [452, .85], [740, .95], [800, 1.15], [860, .9], [990, 1.1], [1052, .9], [1150, 1.2]].map(([x, s]) => <Pine key={x} x={x} y={374} s={s} fill={c.ground} dark="#0c2a1e" />)}
    <Oak x={236} y={374} s={1} fill="#e0a13a" light="#ffe08a" /><Oak x={926} y={374} s={0.9} fill="#d9772f" light="#ffc27a" />
    <rect y="376" width="1200" height="50" fill={c.ground} /><path d="M0 379H1200" stroke={c.wall} strokeWidth="6" />
  </>
)
const City = ({ c }) => (
  <>
    <circle cx="850" cy="108" r="48" fill={c.sun} /><circle cx="872" cy="96" r="42" fill={c.sky} />
    <g fill={c.sun}>{range(34, i => <circle key={i} cx={(i * 211) % 1200} cy={14 + ((i * 53) % 170)} r={i % 4 ? 1.6 : 2.8} opacity={i % 3 ? 0.6 : 1} />)}</g>
    {range(17, i => <Block key={i} x={36 + i * 72} y={350} w={62 + ((i * 11) % 24)} h={96 + ((i * 47) % 110)} fill={c.far} step={i % 3 === 0} />)}
    {range(14, i => <Block key={i} x={28 + i * 90} y={376} w={66 + ((i * 17) % 22)} h={76 + ((i * 59) % 92)} fill={c.mid} glow={c.cream} step={i % 4 === 1} />)}
    <ClockTower x={600} y={376} s={1.45} fill={c.near} glow={c.sun} accent={c.accent} />
    <rect y="376" width="1200" height="50" fill={c.ground} /><path d="M0 379H1200" stroke={c.accent} strokeWidth="5" />
    <g fill={c.cream}>{range(24, i => <circle key={i} cx={25 + i * 50} cy="402" r="3.500" opacity="0.8" />)}</g>
  </>
)
const Valley = ({ c }) => (
  <>
    <circle cx="390" cy="146" r="72" fill={c.sun} />
    <Cloud x={180} y={84} s={0.9} /><Cloud x={1000} y={104} s={1.1} /><Cloud x={640} y={54} s={0.7} />
    <Peak x={820} y={320} w={620} h={226} fill={c.far} snow="#fff6f3" />
    <path d="M0 290C140 240 300 250 440 286S760 312 900 280 1120 262 1200 280V426H0Z" fill={c.mid} />
    <path d="M0 330C200 300 380 330 560 338S960 300 1200 330V426H0Z" fill={c.near} />
    <g stroke={c.mid} strokeWidth="5" fill="none" opacity="0.6"><path d="M720 336C860 318 1000 316 1200 340M700 352C860 336 1010 334 1200 356" /></g>
    {[[250, 352, .8], [330, 344, .6], [900, 336, .62], [1000, 340, .75]].map(([x, y, s]) => <Blossom key={x} x={x} y={y} s={s} />)}
    <Blossom x={600} y={378} s={2.05} /><Blossom x={90} y={378} s={1.35} /><Blossom x={1130} y={378} s={1.3} fill="#f6a7c4" deep="#e77aa6" />
    <House x={1010} y={378} s={1} wall={c.cream} roof="#5c3b3b" glow={c.sun} /><House x={200} y={378} s={0.9} wall={c.cream} roof={c.accent} glow="#ffd45e" />
    <rect y="376" width="1200" height="50" fill={c.ground} /><rect y="376" width="1200" height="8" fill={c.wall} />
    <g fill="#fbc3d7">{range(26, i => <ellipse key={i} cx={(i * 137) % 1200} cy={110 + ((i * 61) % 290)} rx="5" ry="3" transform={`rotate(${i * 40} ${(i * 137) % 1200} ${110 + ((i * 61) % 290)})`} />)}</g>
  </>
)
const Junction = ({ c }) => (
  <>
    <circle cx="706" cy="140" r="70" fill={c.sun} />
    <Cloud x={210} y={84} s={1} fill={c.cream} /><Cloud x={980} y={74} s={1.1} fill={c.cream} /><Cloud x={500} y={62} s={0.7} fill={c.cream} />
    <path d="M0 286C150 226 280 236 420 262S700 222 860 236 1090 276 1200 240V426H0Z" fill={c.far} />
    {/* The line above crosses all the others. */}
    <path fill={c.mid} fillRule="evenodd" d={`M0 232H1200V350H0Z${range(13, i => `M${14 + i * 94} 350V292a33 33 0 0 1 66 0v58Z`).join('')}`} /><rect y="226" width="1200" height="9" fill={c.near} />
    <path d="M0 338H1200V426H0Z" fill={c.near} />
    <g fill="none" stroke={c.wallDark} strokeWidth="4" opacity="0.75">{[-560, -330, -130, 130, 330, 560].map(x => <path key={x} d={`M${600 + x * 0.42} 338L${600 + x * 1.35} 378`} />)}</g>
    <Semaphore x={350} y={362} s={1.05} post={c.ground} go /><Semaphore x={204} y={370} s={1.25} post={c.ground} /><Semaphore x={850} y={362} s={1.05} post={c.ground} />
    <SignalBox x={594} y={376} s={1.5} brick={c.mid} roof={c.ground} wall={c.cream} />
    <WaterTower x={1010} y={376} s={1.3} tank={c.mid} frame={c.ground} /><SignalBox x={66} y={376} s={0.8} brick={c.mid} roof={c.ground} wall={c.cream} /><Semaphore x={1144} y={374} s={1.2} post={c.ground} go />
    <rect y="376" width="1200" height="50" fill={c.ground} /><path d="M0 379H1200" stroke={c.wallDark} strokeWidth="6" />
    <g stroke={c.near} strokeWidth="7">{range(40, i => <path key={i} d={`M${12 + i * 30} 394v14`} />)}</g>
  </>
)
const PLACES = { sql: Harbour, postgres: Passes, mongo: Forest, node: City, spring: Valley, design: Junction }

/** The country a line runs through. `inside` is drawn in the scene's own units, with the rails at y = 376. */
export default function Scene({ line, className = '', view = '0 0 1200 420', align = 'xMidYMax', inside, children }) {
  const c = REGIONS[line]
  const Place = PLACES[line]
  return (
    <div className={`scene ${className}`} style={{ background: c.sky }}>
      <svg viewBox={view} preserveAspectRatio={`${align} slice`} aria-hidden="true">
        <rect width="1200" height="420" y="-400" fill={c.sky} /><rect width="1200" height="420" fill={c.sky} /><rect y="170" width="1200" height="250" fill={c.low} />
        <Place c={c} />
        {inside}
        <rect y="420" width="1200" height="400" fill={line === 'sql' || line === 'postgres' ? c.wall : c.ground} />
      </svg>
      {children}
    </div>
  )
}
