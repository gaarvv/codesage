// The worker side: answers messages from client.js.
export function listen(engine, levels) {
  const byId = new Map(levels.map(l => [l.id, l]))
  self.onmessage = async ({ data: { id, action, levelId, ...input } }) => {
    try {
      const result = await engine[action]({ ...input, level: byId.get(levelId) })
      self.postMessage({ id, result })
    } catch (e) {
      self.postMessage({ id, failure: e?.message ?? String(e) })
    }
  }
}
