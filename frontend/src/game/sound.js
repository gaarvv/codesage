// Short station chimes, made with the Web Audio API so there are no files to load.
import { getProgress } from './store.js'

let audio
const TUNES = {
  arrive: [[523, 0], [659, 0.11], [784, 0.22], [1047, 0.36]],
  right: [[659, 0], [880, 0.08]],
  wrong: [[196, 0], [165, 0.12]],
  tap: [[440, 0]],
  coin: [[988, 0], [1319, 0.07]],
  depart: [[392, 0], [494, 0.09], [587, 0.18], [784, 0.3], [988, 0.46], [1175, 0.6]],
  step: [[587, 0]],
}

export function play(name) {
  if (!getProgress().sound) return
  try {
    audio ??= new AudioContext()
    audio.resume()
    for (const [pitch, at] of TUNES[name]) {
      const start = audio.currentTime + at
      const note = audio.createOscillator()
      const volume = audio.createGain()
      note.type = 'sine'
      note.frequency.value = pitch
      volume.gain.setValueAtTime(0, start)
      volume.gain.linearRampToValueAtTime(name === 'tap' || name === 'step' ? 0.03 : 0.09, start + 0.015)
      volume.gain.exponentialRampToValueAtTime(0.0001, start + (name === 'tap' || name === 'step' ? 0.08 : 0.5))
      note.connect(volume).connect(audio.destination)
      note.start(start)
      note.stop(start + 0.55)
    }
  } catch { /* Sound is optional. */ }
}
