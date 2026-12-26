// The worker side: answers messages from client.js. `items` is a Map from id
// to everything that can be graded: stops, builds and test tasks. `ready` is for
// engines that fetch something big, but only for some of their items.
const nothing = async () => true
export function listen(engine, items) {
  self.onmessage = async ({ data: { id, action, levelId, ...input } }) => {
    try {
      const result = await (engine[action] ?? nothing)({ ...input, level: items.get(levelId), beat: () => self.postMessage({ id, beat: true }) })
      self.postMessage({ id, result })
    } catch (e) {
      self.postMessage({ id, failure: e?.message ?? String(e) })
    }
  }
}
