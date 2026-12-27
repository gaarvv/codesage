import { useMemo } from 'react'
import { describe, readDrawing } from '../../traffic/drawing.js'
import { number } from '../../traffic/goals.js'
import { priceOf } from '../../traffic/parts.js'
import Canvas, { Legend } from './Canvas.jsx'

/** A finished drawing, to look at. The words say what the picture leaves out: the settings. */
export default function System({ text, scene, label }) {
  const drawing = useMemo(() => readDrawing(text), [text])
  if (!drawing) return null
  return (
    <div className="system">
      <div className="board-sky"><Canvas drawing={drawing} scene={scene} label={label} fit={false} /><div className="board-foot"><Legend scene={scene} /><b>${number(priceOf(drawing))} a month</b></div></div>
      <ul className="system-words">{describe(drawing, scene).split('\n').slice(1).map(line => <li key={line}>{line}</li>)}</ul>
    </div>
  )
}
