import { useCallback, useEffect, useState, type ComponentType } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Side } from '../../engine/types.ts'
import { Credits } from '../../ui/Credits.tsx'
import { arriveIfLost } from '../../ui/arrival.ts'
import { Steps } from '../../ui/Steps.tsx'
import { TopBar } from '../../ui/TopBar.tsx'
import type { Session } from '../runway/useSession.ts'
import { useStepKeys } from '../runway/useShortcuts.ts'
import { MatchupNotice } from '../session/MatchupNotice.tsx'
import { SavedNotice } from '../session/SavedNotice.tsx'
import type { FlightPlanProps } from './FlightPlanView.tsx'
import '../scout/ScoutPage.css'

type State =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; View: ComponentType<FlightPlanProps> }

/** The frame of the sheet. What it needs arrives when it opens. */
export function FlightPlanPage({ dataset, session }: { dataset: Dataset; session: Session }) {
  const { planner, invented } = dataset
  const { history, dispatch } = session
  const [state, setState] = useState<State>({ kind: 'loading' })
  const load = useCallback(() => {
    import('./FlightPlanView.tsx').then(
      ({ FlightPlanView }) => setState({ kind: 'ready', View: FlightPlanView }),
      (error: unknown) => {
        console.error(error)
        setState({ kind: 'failed' })
      },
    )
  }, [])
  useEffect(load, [load])
  useStepKeys(session)
  // The sheet is not in the menu, and it arrives after its frame.
  useEffect(() => {
    if (state.kind === 'ready') arriveIfLost()
  }, [state])

  const onTeam = (side: Side, index: number) => {
    session.setFocus(null)
    session.setTurn(null)
    dispatch({ type: 'team', side, index })
  }

  return (
    <div className="scout paper">
      <TopBar
        screen="flight-plan"
        matchup={{ teams: planner.teams, selected: history.present.teams, onTeam }}
        tools={
          <Steps
            past={history.past.length}
            future={history.future.length}
            onStep={(type) => dispatch({ type })}
          />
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
        <state.View {...{ dataset, session }} />
      ) : state.kind === 'loading' ? (
        <p className="message" role="status">
          Printing the sheet…
        </p>
      ) : (
        <div className="message" role="alert">
          <h1>The sheet could not be loaded.</h1>
          <p>Your plan is safe in Runway. Check the connection and try again.</p>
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
