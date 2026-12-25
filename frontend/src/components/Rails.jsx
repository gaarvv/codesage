import { REGIONS } from '../content/regions.js'
import { summary, useProgress } from '../game/store.js'
import Scene from './Scene.jsx'
import { TrainGroup, trainLength } from './TrainArt.jsx'

const LAMPS = { wait: ['#5b6b66', '#5b6b66'], check: ['#5b6b66', '#ffc02e'], stop: ['#ff4d3d', '#5b6b66'], go: ['#5b6b66', '#3ddc84'] }

const Signal = ({ state, x }) => {
  const [top, bottom] = LAMPS[state]
  return (
    <g transform={`translate(${x} 376)`}>
      <rect x="-3.500" y="-74" width="7" height="74" fill="#10231f" /><rect x="-15" y="-134" width="30" height="64" rx="15" fill="#10231f" stroke="#fff" strokeWidth="3" />
      {[[top, -118], [bottom, -88]].map(([fill, y]) => <g key={y}>{fill !== '#5b6b66' && <circle cy={y} r="17" fill={fill} opacity="0.35" />}<circle cy={y} r="9" fill={fill} /></g>)}
    </g>
  )
}

/** The learner's own train, waiting for the signal. States: wait, check, stop, go. */
export default function Rails({ line, state = 'wait', children }) {
  const { train } = summary(useProgress())
  return (
    <Scene
      line={line} className="rails" view="0 150 1200 270"
      inside={(
        <>
          <Signal state={state} x={660} />
          <g transform={`translate(${620 - trainLength(train)} 376)`}><g className="rails-train" data-state={state}><TrainGroup {...train} /></g></g>
        </>
      )}
    >
      {children}
    </Scene>
  )
}

/** The train crossing its country, over and over. */
export function Crossing({ line, view, children, className }) {
  const { train } = summary(useProgress())
  return <Scene line={line} view={view} className={className} inside={<g transform="translate(0 376)"><g className="crossing" style={{ '--from': `${-trainLength(train) - 40}px` }}><TrainGroup {...train} /></g></g>}>{children}</Scene>
}

export const regionOf = line => REGIONS[line]
