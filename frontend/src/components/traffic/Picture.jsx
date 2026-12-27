import { useEffect, useMemo, useState } from 'react'
import { tryOut } from '../../engine/client.js'
import { readDrawing } from '../../traffic/drawing.js'
import Canvas, { Legend } from './Canvas.jsx'

/** One step of a lesson that is about a drawing. The numbers in it come from a real evening, not from us. */
export default function Picture({ visual, step, item }) {
  const [evenings, setEvenings] = useState({})
  const { system, at, broken } = visual.frames[step]
  const key = `${system} ${broken ?? ''}`
  const known = key in evenings
  const scene = visual.scene ?? item.scene
  const drawing = useMemo(() => readDrawing(system), [system])
  useEffect(() => {
    if (at === undefined || known) return
    let here = true
    // Without the numbers, the drawing still shows what belongs together.
    tryOut('traffic', item.id, system, { broken, example: true }).then(({ play }) => { if (here) setEvenings(all => ({ ...all, [key]: play?.minutes })) }, () => {})
    return () => { here = false }
  }, [at, known, key, system, broken, item])
  return <><Canvas drawing={drawing} scene={scene} minutes={at === undefined ? undefined : evenings[key]} at={at} label="The example" fit={false} /><Legend scene={scene} /></>
}
