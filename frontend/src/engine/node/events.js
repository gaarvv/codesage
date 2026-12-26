export class EventEmitter {
  #handlers = new Map()
  on(event, fn) {
    this.#handlers.set(event, [...(this.#handlers.get(event) ?? []), fn])
    return this
  }
  once(event, fn) {
    const wrapped = (...args) => { this.off(event, wrapped); fn.apply(this, args) }
    return this.on(event, wrapped)
  }
  off(event, fn) {
    this.#handlers.set(event, (this.#handlers.get(event) ?? []).filter(h => h !== fn))
    return this
  }
  emit(event, ...args) {
    const handlers = this.#handlers.get(event) ?? []
    if (event === 'error' && handlers.length === 0) throw args[0]
    handlers.forEach(h => h.apply(this, args))
    return handlers.length > 0
  }
  listenerCount(event) { return (this.#handlers.get(event) ?? []).length }
  removeAllListeners(event) { event === undefined ? this.#handlers.clear() : this.#handlers.delete(event); return this }
}
EventEmitter.prototype.addListener = EventEmitter.prototype.on
EventEmitter.prototype.removeListener = EventEmitter.prototype.off
EventEmitter.EventEmitter = EventEmitter
/** Waits for an event: `const [train] = await once(station, 'arrival')`. */
EventEmitter.once = (emitter, event) => new Promise((resolve, reject) => {
  emitter.once(event, (...args) => resolve(args))
  if (event !== 'error') emitter.once('error', reject)
})
