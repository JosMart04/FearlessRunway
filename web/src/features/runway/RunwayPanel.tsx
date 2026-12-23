import type { Chance } from '../../engine/curve.ts'
import type { Ahead } from '../../engine/lookahead.ts'
import { recordSize, type Runway } from '../../engine/runway.ts'
import type { Planner } from '../../data/planner.ts'
import { baselineCopy, curveCopy, lastGameCopy, optionsCopy, plural, recordNote, ROLE_NAMES } from './copy.ts'
import { methodCopy } from '../../ui/coverage.ts'
import { errorCopy, gamesAheadCopy, orderCopy, poolCopy } from './look-ahead-copy.ts'
import './Panel.css'

interface Props {
  runway: Runway
  game: number
  /** What would be left in each game. Not where the picks are a fact. */
  ahead?: (Ahead | null)[]
  chance: (options: number) => Chance | null
  planner: Planner
  championName: (id: string) => string
  /** Opens the pool, to add, remove or mark champions. Not where pools are only read. */
  onPool?: () => void
  onClose: () => void
}

/** Everything behind the big number of a runway. */
export function RunwayPanel(props: Props) {
  const { runway, game, ahead, chance, planner, championName, onPool, onClose } = props
  const { starter, record, lights, edited } = runway
  const note = recordNote(record, starter, planner.coverage)
  const last = record === 'known' || record === 'small-sample' ? lastGameCopy(starter, planner.coverage) : null
  const then = ahead ? gamesAheadCopy(ahead) : null
  const pool = ahead ? poolCopy(planner, starter) : null
  const order = ahead ? orderCopy(planner, starter, championName) : []
  const recorded = recordSize(starter)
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
      {(lights.length > 0 || edited || runway.picked) && (
        <p className="card__text">{optionsCopy(runway, game, championName)}</p>
      )}
      {record === 'known' && (
        <>
          <p className="card__text">{curveCopy(runway, chance)}</p>
          <p className="card__text">
            {edited ? 'The record' : 'The pool'}: {plural(recorded, 'comfort pick')} from{' '}
            {plural(starter.windowGames, 'game')} in the last {planner.windowDays} days.{' '}
            {baselineCopy(starter.role, planner)}
          </p>
        </>
      )}
      {last && <p className="card__text">{last}</p>}
      {record !== 'known' && edited && <p className="card__text">{curveCopy(runway, chance)}</p>}
      {record === 'small-sample' && !edited && (
        <p className="card__text">
          It takes {planner.minimumGames} games to raise an alert or give a chance.
        </p>
      )}
      {(then || pool) && (
        <div className="card__part card__ahead">
          <h3>Look ahead</h3>
          {then && <p>{then}</p>}
          {order.map(({ title, text }) => (
            <p key={title}>
              <strong>{title}:</strong> {text}.
            </p>
          ))}
          {pool && <p>How often pros picked these champions while they were still open. {pool}</p>}
          {then && (
            <p>
              {methodCopy(planner)} {errorCopy(planner)}
            </p>
          )}
        </div>
      )}
      {onPool && (
        <div className="card__actions">
          <button type="button" className="button" onClick={onPool}>
            {lights.length > 0 || edited ? 'Edit this pool' : 'Add champions'}
          </button>
        </div>
      )}
    </section>
  )
}
