import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <section className="notice">
      <h1>This stop isn’t on the map</h1>
      <p>The address may be mistyped, or the page may have moved.</p>
      <Link className="btn btn-main" to="/map">Open the map</Link>
    </section>
  )
}
