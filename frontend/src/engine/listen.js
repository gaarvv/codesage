// The worker side: answers messages from client.js. `items` is a Map from id
// to everything that can be graded: stops, builds and test tasks. `more` fetches
// another such Map, the first time somebody asks for something that isn't in
// `items`. `ready` is for engines that fetch something big, but only for some items.
const nothing = async () => true
export function listen(engine, items, more) {
  let fetched
  async function find(id) {
    if (id === undefined || items.has(id) || !more) return items.get(id)
    fetched ??= more()
    try { return (await fetched).get(id) } catch (e) {
      fetched = undefined // so the next click tries again
      throw new Error('This couldn’t be loaded. Check your connection and try again.', { cause: e })
    }
  }
  self.onmessage = async ({ data: { id, action, levelId, ...input } }) => {
    try {
      const result = await (engine[action] ?? nothing)({ ...input, level: await find(levelId), beat: halfway => self.postMessage({ id, beat: halfway }) })
      self.postMessage({ id, result })
    } catch (e) {
      self.postMessage({ id, failure: e?.message ?? String(e) })
    }
  }
}
