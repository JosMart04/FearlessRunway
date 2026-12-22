import { useEffect, useState } from 'react'
import { loadDataset, type Dataset } from './data/load.ts'
import { RunwayScreen } from './features/runway/RunwayScreen.tsx'
import './App.css'

type State = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; dataset: Dataset }

export function App() {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    loadDataset().then(
      (dataset) => current && setState({ kind: 'ready', dataset }),
      (error: unknown) => {
        console.error(error)
        if (current) setState({ kind: 'failed' })
      },
    )
    return () => {
      current = false
    }
  }, [attempt])

  if (state.kind === 'ready') return <RunwayScreen dataset={state.dataset} />
  if (state.kind === 'loading') {
    return (
      <p className="message" role="status">
        Turning the lights on…
      </p>
    )
  }
  return (
    <div className="message" role="alert">
      <h1>The match data could not be read.</h1>
      <p>
        The file is damaged or incomplete. Build it again with{' '}
        <code>uv run python -m ingest.export</code>, restart the app and try again.
      </p>
      <button
        type="button"
        className="button"
        onClick={() => {
          setState({ kind: 'loading' })
          setAttempt(attempt + 1)
        }}
      >
        Try again
      </button>
    </div>
  )
}
