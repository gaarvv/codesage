import { Component } from 'react'

export default class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <section className="notice">
        <h1>This page stopped working</h1>
        <p>Your progress is saved. Reload the page to carry on.</p>
        <button className="btn" onClick={() => location.reload()}>Reload</button>
      </section>
    )
  }
}
