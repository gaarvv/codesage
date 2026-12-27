// The build of module 6: the short links again, but this time everybody uses them.
import { atMost, breaking, fast, needed, roomy, working } from '../../../../traffic/goals.js'
import { counts, draw } from '../drawn.js'

export const LINKS = {
  people: 5800, distance: 40,
  asks: [{ id: 'open', name: 'Open a link', share: 0.95, reads: 1 }, { id: 'make', name: 'Make a link', share: 0.05, writes: 1 }],
  things: { count: 5e6, skew: 1.05, kb: 0.5 },
}
/** From 19:25 on, twice as many people come, and all the new ones want the same link. */
const PRINTED = { hot: { from: 25, more: 1 } }

export default {
  kind: 'traffic', scene: LINKS, shop: ['cache', 'copy', 'server', 'queue', 'cdn'],
  intro: 'Your short links are a hit. Now 5,800 people a second use them, and the database is drowning. Almost everyone opens the same few links. Does it really have to look them up every time?',
  steps: [
    'Open the line once before you change anything. Where does it jam?',
    'Change the drawing, then open the line again. Every part costs money, so “add more of everything” won’t win.',
    'Tap a part to see its settings, or to change who it talks to.',
    'Break a server, and see if the others can carry everyone.',
  ],
  adds: { 'system.json': draw('balancer', 'server', 'server', 'server', 'database') },
  solution: { 'system.json': draw('balancer', 'server', 'server', 'server', 'server', 'server', 'database', ['cache', { keep: 3600, alone: 1 }]) },
  hints: [
    'The red bubble shows the jam. Making any other part stronger doesn’t change a thing.',
    '95 of 100 requests only read, and most of them want the same links. A cache answers those without the database.',
    'Three servers can do 7,500 requests a second. With one of them gone, 5,000 are left, and 5,800 people are coming.',
  ],
  checks: [
    ...counts('works', fast(95, 200), working(999), atMost(500), breaking('server')),
    ...counts('rule',
      fast(95, 200, { ...PRINTED, name: 'That evening, 95 of 100 answers still come within 200 ms' }),
      working(999, { ...PRINTED, name: 'That evening, 999 of 1,000 requests still work' })),
    ...counts('tidy', needed(), roomy(85)),
  ],
  rule: {
    name: 'A newspaper prints one of the links',
    story: 'At 19:25, a newspaper puts one of your links on its front page. From then on, twice as many people come, and all the new ones want the same link. Your $500 stay what they are.',
    files: [],
  },
  interview: [
    ['How did you know what to change first?', 'I looked for the bottleneck. 5,800 requests a second arrived, and the database could do 1,500. The servers were less than 80% busy, so more of them would only have sent more people into the same line.'],
    ['Why a cache, and not more copies of the database?', 'Both take reading away from the database. But 95% of the requests want one of a few popular links, so a small cache in memory answers most of them for $45. For the same relief I would have needed three or four copies at $90 each. And a link never changes, so the cache can keep it for an hour without ever being wrong.'],
    ['What happens when a server dies?', 'The load balancer notices, and sends everyone to the others. So the others need enough room: with five servers, each of them takes a quarter more. What the dead server was working on is lost, which is a handful of requests.'],
    ['And when the cache dies?', 'Then everything lands on the database, which can’t take it. So the cache isn’t just an extra any more: the system depends on it. In real life I’d run two, or let the servers keep the most popular links in their own memory for a few seconds.'],
    ['One link is suddenly opened a million times. What breaks?', 'Not the cache: one popular key is what it’s best at. The danger is the moment when that key runs out. Then hundreds of requests miss at once, and all ask the database for the same row. So only one of them asks, and the others wait for its answer.'],
    ['Would you draw it like this on the first day?', 'No. For a hundred people a day, one server and one database are fine. I’d measure, and add the cache when the database gets busy. But I’d make sure from the start that the servers remember nothing themselves, so that I can add more of them at any time.'],
  ],
  takeaway: 'You found the jam, took the work away from it, and kept enough room for a bad evening. That’s what most questions about big systems come down to.',
}
