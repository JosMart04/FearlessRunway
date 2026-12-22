import type { Chance } from '../../engine/curve.ts'
import type { Runway } from '../../engine/runway.ts'
import type { Planner } from '../../data/planner.ts'
import { baselineCopy, chanceCopy, optionsCopy, plural, recordNote, ROLE_NAMES } from './copy.ts'
import './Panel.css'

interface Props {
  runway: Runway
  game: number
  chance: Chance | null
  planner: Planner
  championName: (id: string) => string
  onClose: () => void
}

/** Everything behind the big number of a runway. */
export function RunwayPanel({ runway, game, chance, planner, championName, onClose }: Props) {
  const { starter, record, options, lights } = runway
  const note = recordNote(record, starter)
  return (
    <section className="card" aria-labelledby="card-title">
      <header className="card__head">
        <h2 id="card-title">
          {ROLE_NAMES[starter.role]} {starter.player ?? ''}
        </h2>
        <button type="button" className="card__close" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>
      {note && <p className="card__state">{note}</p>}
      {(lights.length > 0 || runway.picked) && (
        <p className="card__text">{optionsCopy(runway, game, championName)}</p>
      )}
      {record === 'known' && (
        <>
          <p className="card__text">{chanceCopy(options, chance)}</p>
          <p className="card__text">
            The pool: {plural(lights.length, 'comfort pick')} from{' '}
            {plural(starter.windowGames, 'game')} in the last {planner.windowDays} days.{' '}
            {baselineCopy(starter.role, planner)}
          </p>
        </>
      )}
      {record === 'small-sample' && (
        <p className="card__text">
          It takes {planner.minimumGames} games to raise an alert or give a chance.
        </p>
      )}
    </section>
  )
}
