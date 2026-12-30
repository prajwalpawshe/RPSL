import { Component } from 'react'

// Last line of defence: a render error shows a branded recovery screen
// instead of a blank page. A failed lazy chunk (usually after a new
// deployment replaced the old files) is fixed by a reload.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidUpdate(previous) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  componentDidCatch(error, info) {
    console.error('RPSL page error', error, info?.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    const staleChunk = /dynamically imported module|Importing a module script failed|Failed to fetch/i.test(String(this.state.error?.message))
    return (
      <section className="app-fallback" role="alert">
        <div>
          <p>RPSL</p>
          <h1>{staleChunk ? 'A new version is available' : 'Something went wrong'}</h1>
          <span>{staleChunk ? 'The site was just updated. Reload to continue.' : 'Please reload the page. If this keeps happening, contact RPSL support.'}</span>
          <div>
            <button type="button" onClick={() => window.location.reload()}>Reload page</button>
            <a href="#/home" onClick={() => this.setState({ error: null })}>Go to home</a>
          </div>
        </div>
      </section>
    )
  }
}
