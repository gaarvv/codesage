import Talk from './Talk.jsx'

/** The talk of an example, one step at a time. */
export default function TalkPicture({ visual, step }) {
  const { shown } = visual.frames[step]
  return <Talk talk={visual.talk} services={visual.services} shown={shown} fresh={visual.frames[step - 1]?.shown ?? 0} label="What they have said so far" />
}
