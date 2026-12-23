import { useCallback, useEffect, useState, type ComponentType } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Replays } from '../../data/replay.ts'
import { arriveIfLost } from '../../ui/arrival.ts'
import { TopBar } from '../../ui/TopBar.tsx'
import type { Place } from './place.ts'
import type { ReplayProps } from './ReplayView.tsx'
import '../scout/ScoutPage.css'

type State =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; replays: Replays; View: ComponentType<ReplayProps> }

interface Props {
  dataset: Dataset
  place: Place
  setPlace: (place: Place) => void
  /** The two teams of the plan, to offer the series that they played. */
  plan: ReplayProps['plan']
}

/** The frame of Replay. The series and the screen itself arrive when it opens. */
export function ReplayPage({ dataset, place, setPlace, plan }: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const load = useCallback(() => {
    Promise.all([dataset.loadReplays(), import('./ReplayView.tsx')]).then(
      ([replays, { ReplayView }]) => setState({ kind: 'ready', replays, View: ReplayView }),
      (error: unknown) => {
        console.error(error)
        setState({ kind: 'failed' })
      },
    )
  }, [dataset])
  useEffect(load, [load])
  // Its bar is another one once the series are here.
  useEffect(() => {
    if (state.kind === 'ready') arriveIfLost()
  }, [state])

  if (state.kind === 'ready') return <state.View {...{ dataset, place, setPlace, plan }} replays={state.replays} />
  return (
    <div className="scout">
      <TopBar screen="replay" />
      {state.kind === 'loading' ? (
        <p className="message" role="status">
          Rewinding the series…
        </p>
      ) : (
        <div className="message" role="alert">
          <h1>The series could not be loaded.</h1>
          <p>Your plan in Runway is safe. Check the connection and try again.</p>
          <button
            type="button"
            className="button"
            onClick={() => {
              setState({ kind: 'loading' })
              load()
            }}
          >
            Try again
          </button>
        </div>
      )}
    </div>
  )
}
