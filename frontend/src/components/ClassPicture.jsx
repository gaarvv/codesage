import { useMemo } from 'react'
import { LANGUAGES } from '../content/language.js'
import { readClasses } from '../diagram/read.js'
import Diagram from './Diagram.jsx'
import '../styles/design.css'

/** The classes of an example, which join the drawing one step at a time. */
export default function ClassPicture({ visual, step, code, kind }) {
  const model = useMemo(() => {
    const { id, ending } = LANGUAGES.find(l => l.kind === kind)
    const { classes, links } = readClasses({ [`example${ending}`]: code }, id)
    const drawn = visual.frames.at(-1).show // Whatever is never shown shouldn't leave a gap.
    return { classes: classes.filter(c => drawn.includes(c.name)), links: links.filter(l => drawn.includes(l.from) && drawn.includes(l.to)) }
  }, [visual, code, kind])
  const { show, fresh } = visual.frames[step]
  return <Diagram model={model} show={show} fresh={fresh} />
}
