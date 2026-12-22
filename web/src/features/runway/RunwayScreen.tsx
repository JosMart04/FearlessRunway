import { useMemo, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import { chanceAt } from '../../engine/curve.ts'
import { contested as contestedOf } from '../../engine/decision.ts'
import { headline } from '../../engine/headline.ts'
import { teamRunways } from '../../engine/runway.ts'
import { SIDES, type Side } from '../../engine/types.ts'
import { headlineCopy } from './copy.ts'
import { Lane } from './Lane.tsx'
import { Legend } from './Legend.tsx'
import { lineupsOf, usePlan } from './usePlan.ts'
import './RunwayScreen.css'

export function RunwayScreen({ dataset }: { dataset: Dataset }) {
  const { planner, invented } = dataset
  const [history, dispatch] = usePlan(planner.teams)
  const [selectedGame, setGame] = useState(0)

  const plan = history.present
  const { series } = plan
  const game = Math.min(selectedGame, series.games.length - 1)
  const lineups = useMemo(() => lineupsOf(planner.teams, plan), [planner, plan])
  const contested = useMemo(() => contestedOf(lineups), [lineups])
  const names = useMemo(
    () => new Map(planner.champions.map((champion) => [champion.id, champion.name])),
    [planner],
  )
  const championName = (id: string) => names.get(id) ?? 'Unknown champion'

  /** Every runway of every game: views[game][side][lane]. */
  const views = useMemo(
    () =>
      series.games.map((_, index) => ({
        us: teamRunways(series, index, 'us', lineups),
        them: teamRunways(series, index, 'them', lineups),
      })),
    [series, lineups],
  )

  const title = headlineCopy(headline(series, lineups), lineups, planner, (options) =>
    chanceAt(planner.curve, options),
  )

  const block = (side: Side) => (
    <div className={`block block--${side}`}>
      <h2 className="block__team">{lineups[side].name}</h2>
      <div className="block__lanes">
        {views[game]![side].map((runway, index) => (
          <Lane
            key={runway.starter.role}
            runway={runway}
            games={views.map((view) => view[side][index]!)}
            game={game}
            index={index}
            contested={contested}
            planner={planner}
            championName={championName}
          />
        ))}
      </div>
    </div>
  )

  return (
    <div className="screen">
      <header className="bar">
        <p className="bar__brand">FearlessRunway</p>
        <div className="bar__matchup">
          {SIDES.map((side) => (
            <label key={side} className={`bar__team bar__team--${side}`}>
              <span>{side === 'us' ? 'Us' : 'Opponent'}</span>
              <select
                value={plan.teams[side]}
                onChange={(event) =>
                  dispatch({ type: 'team', side, index: Number(event.target.value) })
                }
              >
                {planner.teams.map((team, index) => (
                  <option key={team.name} value={index}>
                    {team.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <button
          type="button"
          className="button"
          onClick={() => dispatch({ type: plan.example ? 'reset-series' : 'example' })}
        >
          {plan.example ? 'Clear example series' : 'Load example series'}
        </button>
      </header>

      {invented && (
        <p className="notice">
          <strong>Invented data.</strong> These teams, players and numbers are made up. To see real
          ones, build them from your own copy of the match data, as the README explains.
        </p>
      )}
      {plan.example && (
        <p className="notice notice--example" role="status">
          <strong>Example series.</strong> Filled by one rule: each player takes their most-played
          comfort champion still free. Not a prediction or a recommendation.
        </p>
      )}

      <div className="headline">
        <h1>{title.title}</h1>
        <p>{title.detail}</p>
      </div>

      <main className="stage">
        {block('them')}
        <nav className="games" aria-label="Games of the series">
          {series.games.map((_, index) => (
            <button
              key={index}
              type="button"
              className="games__game"
              aria-current={index === game ? 'step' : undefined}
              onClick={() => setGame(index)}
            >
              Game {index + 1}
            </button>
          ))}
        </nav>
        {block('us')}
      </main>

      <aside className="panel">
        <Legend />
      </aside>

      <footer className="credits">
        <p>Match data provided by GRID.</p>
        <p>
          FearlessRunway isn't endorsed by Riot Games and doesn't reflect the views or opinions of
          Riot Games or anyone officially involved in producing or managing Riot Games properties.
          Riot Games, and all associated properties are trademarks or registered trademarks of Riot
          Games, Inc.
        </p>
      </footer>
    </div>
  )
}
