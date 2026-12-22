import { useEffect, useMemo } from 'react'
import type { Dataset } from '../../data/load.ts'
import { countPlaced } from '../../engine/editing.ts'
import type { Role, Side } from '../../engine/types.ts'
import { Credits } from '../../ui/Credits.tsx'
import { TopBar } from '../../ui/TopBar.tsx'
import { openScreen } from '../../ui/useScreen.ts'
import { lineupsOf, wasErased } from '../runway/plan.ts'
import type { Session } from '../runway/useSession.ts'
import { SavedNotice } from '../session/SavedNotice.tsx'
import { matchupCopy } from './matchup.ts'
import { openingOf, type BanToOpen } from './opening.ts'
import type { useReport } from './useReport.ts'
import './ScoutPage.css'

interface Props {
  dataset: Dataset
  session: Session
  report: ReturnType<typeof useReport>
}

/** The frame of Scout: teams, notices, and the report once it is here. */
export function ScoutPage({ dataset, session, report: { state, load } }: Props) {
  const { planner, invented } = dataset
  const { history, dispatch } = session
  const plan = history.present
  const lineups = useMemo(() => lineupsOf(session.teams, plan), [session.teams, plan])
  const game = Math.min(session.game, plan.series.games.length - 1)
  useEffect(load, [load])

  // The last step changed the teams, here or in Runway: that also emptied the series.
  const before = history.past.at(-1)
  const matchupChanged = before !== undefined && before.teams !== plan.teams

  const openInRunway = (ban: BanToOpen) => {
    const name = planner.champions.find(({ id }) => id === ban.championId)?.name ?? 'this champion'
    const { focus, turn } = openingOf(ban, { series: plan.series, game, lineups, name })
    session.setFocus(focus)
    session.setTurn(turn)
    openScreen('runway')
  }
  const fill = (role: Role) => {
    session.setFocus({ kind: 'pool', side: 'us', role })
    session.setTurn(null)
    openScreen('runway')
  }
  const onTeam = (side: Side, index: number) => {
    session.setFocus(null)
    session.setTurn(null)
    dispatch({ type: 'team', side, index })
  }

  return (
    <div className="scout">
      <TopBar screen="scout" teams={planner.teams} selected={plan.teams} onTeam={onTeam} />
      <div className="notices">
        {invented && (
          <p className="notice">
            <strong>Invented data.</strong> These teams, players and numbers are made up.
          </p>
        )}
        <SavedNotice {...{ session, planner }} />
        {matchupChanged && !wasErased(history) && (
          <p className="notice notice--example" role="status">
            {matchupCopy(lineups, countPlaced(before.series.games))}{' '}
            <button type="button" className="link" onClick={() => dispatch({ type: 'undo' })}>
              Undo
            </button>
          </p>
        )}
      </div>
      {state.kind === 'ready' ? (
        <state.Report
          // A new matchup is a new report: nothing of the last one stays open.
          key={`${plan.teams.us}-${plan.teams.them}`}
          scout={state.scout}
          planner={planner}
          lineups={lineups}
          teams={plan.teams}
          series={plan.series}
          game={game}
          onGame={session.setGame}
          onOpen={openInRunway}
          onFill={fill}
          loadVision={dataset.loadVision}
        />
      ) : state.kind === 'loading' ? (
        <p className="message" role="status">
          Reading {lineups.them.name}'s season…
        </p>
      ) : (
        <div className="message" role="alert">
          <h1>The report could not be loaded.</h1>
          <p>Your series in Runway is safe. Check the connection and try again.</p>
          <button type="button" className="button" onClick={load}>
            Try again
          </button>
        </div>
      )}
      <Credits />
    </div>
  )
}
