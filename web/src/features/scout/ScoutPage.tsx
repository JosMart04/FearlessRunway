import { useEffect, useMemo, useRef } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Role, Side } from '../../engine/types.ts'
import { Credits } from '../../ui/Credits.tsx'
import { Steps } from '../../ui/Steps.tsx'
import { TopBar } from '../../ui/TopBar.tsx'
import { openScreen } from '../../ui/useScreen.ts'
import { lineupsOf } from '../runway/plan.ts'
import { originOf, picksOf, type KnownReplays } from '../runway/real-copy.ts'
import type { Session } from '../runway/useSession.ts'
import { useStepKeys } from '../runway/useShortcuts.ts'
import { MatchupNotice } from '../session/MatchupNotice.tsx'
import { SavedNotice } from '../session/SavedNotice.tsx'
import { openingOf, type BanToOpen } from './opening.ts'
import type { useReport } from './useReport.ts'
import './ScoutPage.css'

interface Props {
  dataset: Dataset
  session: Session
  report: ReturnType<typeof useReport>
  replays: KnownReplays
}

/** The frame of Scout: teams, notices, and the report once it is here. */
export function ScoutPage({ dataset, session, report: { state, load }, replays }: Props) {
  const { planner, invented } = dataset
  const { history, dispatch } = session
  const plan = history.present
  const lineups = useMemo(() => lineupsOf(session.teams, plan), [session.teams, plan])
  const who = useMemo(() => picksOf(originOf(plan, replays), plan.series, lineups), [plan, replays, lineups])
  const game = Math.min(session.game, plan.series.games.length - 1)
  useEffect(load, [load])
  useStepKeys(session)
  const { players } = session
  const asked = useRef(players.data !== null)
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    players.load()
  }, [players])

  const openInRunway = (ban: BanToOpen) => {
    const name = planner.champions.find(({ id }) => id === ban.championId)?.name ?? 'this champion'
    const { focus, turn } = openingOf(ban, { series: plan.series, game, lineups, name })
    session.setFocus(focus)
    session.setTurn(turn)
    openScreen('runway')
  }
  const openLane = (role: Role) => {
    session.setFocus({ kind: 'runway', side: 'them', role })
    session.setTurn(null)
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
      <TopBar
        screen="scout"
        matchup={{ teams: planner.teams, selected: plan.teams, onTeam }}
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
        <MatchupNotice session={session} />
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
          who={who}
          game={game}
          onGame={session.setGame}
          onOpen={openInRunway}
          onLane={openLane}
          onFill={fill}
          loadVision={dataset.loadVision}
          loadGames={dataset.loadGames}
          players={players}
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
