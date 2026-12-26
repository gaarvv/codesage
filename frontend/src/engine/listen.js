// The worker side: answers messages from client.js. `items` is a Map from id
// to everything that can be graded: stops, builds and test tasks.
export function listen(engine, items) {
  self.onmessage = async ({ data: { id, action, levelId, ...input } }) => {
    try {
      const result = await engine[action]({ ...input, level: items.get(levelId) })
      self.postMessage({ id, result })
    } catch (e) {
      self.postMessage({ id, failure: e?.message ?? String(e) })
    }
  }
}
