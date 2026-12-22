import { useMemo } from 'react'
import type { Planner } from '../../data/planner.ts'
import { hasList } from '../../engine/runway.ts'
import type { Series } from '../../engine/series.ts'
import { costGroups, squeezeOf, type SqueezedRunway } from '../../engine/squeeze.ts'
import type { Lineups, Role } from '../../engine/types.ts'
import { plural, ROLE_NAMES } from '../../ui/format.ts'
import { LightMark } from '../../ui/LightMark.tsx'
import { Term } from '../../ui/Term.tsx'
import {
  costUnknownCopy,
  squeezeAnswerCopy,
  squeezeCostCopy,
  squeezeCurveCopy,
  squeezeOthersCopy,
  squeezePoolCopy,
  starterList,
  type NameOf,
} from './copy.ts'
import type { BanToOpen } from './opening.ts'
import './Squeeze.css'

interface Props {
  series: Series
  lineups: Lineups
  planner: Planner
  /** The game of the series shown here and in Runway. */
  game: number
  onGame: (game: number) => void
  nameOf: NameOf
  onOpen: (ban: BanToOpen) => void
  /** Opens the pool of one of our players, to write what the record does not know. */
  onFill: (role: Role) => void
}

/** The rest of the runways wait in a fold: the short ones are where an option weighs more. */
const OPEN = 2

/** What every champion would take from the opponent in one game, and what it costs us. */
export function Squeeze({ series, lineups, planner, game, onGame, nameOf, onOpen, onFill }: Props) {
  const report = useMemo(
    () => squeezeOf(series, lineups, game, planner.curve),
    [series, lineups, game, planner],
  )
  const { runways, lists, unknown, decided, costUnknown } = report
  const others = squeezeOthersCopy(report)
  const { us, them } = lineups
  const notKnown = costUnknownCopy(costUnknown)
  const edited = us.starters.some((starter) => hasList(starter) || (starter.removed?.length ?? 0) > 0)
  const rows = (list: SqueezedRunway[]) => (
    <ul className="squeeze">
      {list.map((one) => {
        const { starter, left } = one.runway
        const lightOf = new Map(starter.lights.map((light) => [light.championId, light]))
        return (
          <li key={starter.role}>
            <p className="squeeze__left">{left}</p>
            <div className="squeeze__runway">
              <h3>
                {ROLE_NAMES[starter.role]} {starter.player}
              </h3>
              <p>
                {squeezeCurveCopy(one)} {squeezePoolCopy(one.runway)}
              </p>
            </div>
            <div className="squeeze__groups">
              {costGroups(one.squeezes).map(({ costs, squeezes }) => (
                <div key={costs.join()} className="squeeze__group">
                  <h4>
                    {squeezeCostCopy(costs, edited)}
                    {costs.length === 0 && notKnown && <small>{notKnown}</small>}
                  </h4>
                  <ul>
                    {squeezes.map(({ championId, takes }) => (
                      <li key={championId}>
                        <button
                          type="button"
                          className={`squeeze__champion ${takes.length > 1 ? 'squeeze__champion--more' : ''}`}
                          onClick={() =>
                            onOpen({ ban: 'us', championId, side: 'them', role: starter.role })
                          }
                        >
                          <LightMark
                            state={{ kind: 'available' }}
                            contested={costs.length > 0}
                            added={lightOf.get(championId)?.added}
                            marked={lightOf.get(championId)?.marked}
                          />
                          <span>{nameOf(championId)}</span>
                          {takes.length > 1 && (
                            <small>
                              takes {takes.length}: {takes.map((role) => ROLE_NAMES[role]).join(', ')}
                            </small>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </li>
        )
      })}
    </ul>
  )
  const longer = runways.slice(OPEN)

  return (
    <section className="part" aria-labelledby="squeeze-title">
      <div className="squeeze__head">
        <h2 id="squeeze-title" className="question__title">
          Where can we squeeze them?
        </h2>
        <div className="squeeze__games" role="group" aria-label="Game of your series">
          {series.games.map((_, index) => (
            <button
              key={index}
              type="button"
              className="chip"
              aria-pressed={index === game}
              onClick={() => onGame(index)}
            >
              Game {index + 1}
            </button>
          ))}
        </div>
      </div>
      <p className="answer">{squeezeAnswerCopy(report, them.name, game)}</p>
      {others !== '' && <p className="caution">{others}</p>}
      <p className="sample">
        {runways.length + lists.length > 0 && (
          <>
            Each champion here takes one of {them.name}'s <Term id="comfort">comfort picks</Term> out of
            Game {game + 1}, from the ones that cost {us.name} least. The percentage is how often pros
            picked a comfort champion with that many left.{' '}
          </>
        )}
        It counts your series as it is now, and it is not advice.
      </p>
      {rows(runways.slice(0, OPEN))}
      {lists.length > 0 && (
        <>
          <h3 className="squeeze__lists">From your list, not compared with the record</h3>
          {rows(lists)}
        </>
      )}
      {longer.length > 0 && (
        <details className="roles">
          <summary>
            {plural(longer.length, 'longer runway')}
            {[...runways, ...lists].some(({ runway }) => runway.edited) && ' on record'}: {starterList(longer.map(({ runway }) => runway))}
          </summary>
          {rows(longer)}
        </details>
      )}
      {(unknown.length > 0 || costUnknown.length > 0) && (
        <p className="luck">
          {unknown.length > 0 && `Not enough games to measure for ${them.name}: ${starterList(unknown)}. `}
          {costUnknown.length > 0 &&
            runways.length + lists.length > 0 &&
            `What it would cost ${us.name} is not known for ${starterList(costUnknown)}: not enough games. `}
          {runways.length + lists.length > 0 &&
            costUnknown.map(({ starter }) => (
              <button
                key={starter.role}
                type="button"
                className="link squeeze__fill"
                onClick={() => onFill(starter.role)}
              >
                Add champions for {starter.player ?? ROLE_NAMES[starter.role]}
              </button>
            ))}
        </p>
      )}
      {decided.length > 0 && (
        <p className="luck">
          Already picked in Game {game + 1}: {starterList(decided)}.
        </p>
      )}
    </section>
  )
}
