import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Side } from '../../engine/types.ts'
import { Credits } from '../../ui/Credits.tsx'
import { TopBar } from '../../ui/TopBar.tsx'
import type { Session } from '../runway/useSession.ts'
import { MatchupNotice } from '../session/MatchupNotice.tsx'
import { SavedNotice } from '../session/SavedNotice.tsx'
import type { CrewProps } from './CrewView.tsx'
import '../scout/ScoutPage.css'

type State = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; View: ComponentType<CrewProps> }

/** The frame of Crew. The screen itself, and the file of the players, arrive when it opens. */
export function CrewPage({ dataset, session }: { dataset: Dataset; session: Session }) {
  const { planner, invented } = dataset
  const { history, dispatch, teams, players } = session
  const [state, setState] = useState<State>({ kind: 'loading' })
  const { data, load: loadPlayers } = players
  const asked = useRef(data !== null)

  const load = useCallback(() => {
    import('./CrewView.tsx').then(
      ({ CrewView }) => setState({ kind: 'ready', View: CrewView }),
      (error: unknown) => {
        console.error(error)
        setState({ kind: 'failed' })
      },
    )
  }, [])
  useEffect(load, [load])
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    loadPlayers()
  }, [loadPlayers])

  const onTeam = (side: Side, index: number) => {
    session.setFocus(null)
    session.setTurn(null)
    dispatch({ type: 'team', side, index })
  }
  const step = (type: 'undo' | 'redo', name: string, title: string, disabled: boolean) => (
    <button type="button" className="button" title={title} disabled={disabled} onClick={() => dispatch({ type })}>
      {name}
    </button>
  )

  return (
    <div className="scout">
      <TopBar
        screen="crew"
        teams={teams}
        selected={history.present.teams}
        onTeam={onTeam}
        tools={
          <>
            {step('undo', 'Undo', 'Ctrl+Z', history.past.length === 0)}
            {step('redo', 'Redo', 'Ctrl+Y', history.future.length === 0)}
          </>
        }
      />
      <div className="notices">
        {invented && (
          <p className="notice">
            <strong>Invented data.</strong> These teams, players and numbers are made up.
          </p>
        )}
        <SavedNotice {...{ session, planner }} />
        <MatchupNotice {...{ session }} />
      </div>
      {state.kind === 'ready' ? (
        <state.View key={`${history.present.teams.us}-${history.present.teams.them}`} {...{ dataset, session }} />
      ) : state.kind === 'loading' ? (
        <p className="message" role="status">
          Calling the crew…
        </p>
      ) : (
        <div className="message" role="alert">
          <h1>This screen could not be loaded.</h1>
          <p>Your work is safe. Check the connection and try again.</p>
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
      <Credits />
    </div>
  )
}
