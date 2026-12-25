// Where each line and stop sits on the network map. Lines only run flat,
// upright or at 45 degrees, as on a real transit diagram.
// Label sides: t = above, b = below, r = right, l = left.
export const VIEW = { width: 1330, height: 670, top: 60 }

export const ROUTES = {
  sql: {
    points: [[70, 110], [430, 110], [560, 240], [1010, 240], [1090, 320], [1090, 430]],
    stops: [[70, 110, 't'], [190, 110, 'b'], [310, 110, 't'], [430, 110, 'r'], [560, 240, 'b'], [700, 240, 't'], [860, 240, 't'], [1010, 240, 't'], [1090, 320, 'r'], [1090, 430, 'l']],
  },
  mongo: {
    points: [[70, 420], [370, 420], [460, 330], [860, 330], [920, 390], [920, 430]],
    stops: [[70, 420, 'b'], [170, 420, 'b'], [270, 420, 't'], [370, 420, 'b'], [460, 330, 't'], [580, 330, 'b'], [700, 330, 'b'], [780, 330, 't'], [860, 330, 'r'], [920, 430, 'l']],
  },
  node: {
    points: [[70, 265], [270, 265], [520, 515], [1010, 515]],
    stops: [[70, 265, 't'], [170, 265, 'b'], [270, 265, 'r'], [350, 345, 'l'], [470, 465, 'r'], [560, 515, 'b'], [670, 515, 't'], [780, 515, 'b'], [890, 515, 't'], [1010, 515, 'b']],
  },
  postgres: {
    points: [[1190, 430], [1190, 530], [1100, 620], [190, 620]],
    stops: [[1190, 430, 'r'], [1190, 530, 'r'], [1100, 620, 'b'], [960, 620, 'b'], [810, 620, 'b'], [660, 620, 'b'], [510, 620, 'b'], [360, 620, 'b'], [190, 620, 'b']],
  },
}

export const pathOf = ({ points }) => `M${points.map(p => p.join(' ')).join('L')}`

/** How far along a route a stop is, from 0 to 1. */
export function progressAt({ points, stops }, index) {
  const [x, y] = stops[index]
  let walked = 0
  let found = null
  for (let i = 1; i < points.length; i++) {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]]
    const leg = Math.hypot(bx - ax, by - ay)
    const toStop = Math.hypot(x - ax, y - ay)
    const onLeg = Math.abs(toStop + Math.hypot(bx - x, by - y) - leg) < 0.01
    if (onLeg && found === null) found = walked + toStop
    walked += leg
  }
  return found === null ? null : found / walked
}

// Interchanges join two stops that teach the same idea in different systems.
export const INTERCHANGES = [
  { from: 'sql-6', to: 'mongo-7', idea: 'Grouping' },
  { from: 'sql-7', to: 'mongo-9', idea: 'Joining' },
  { from: 'sql-10', to: 'pg-1', idea: 'SQL continues into Postgres' },
]
