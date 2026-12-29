import type { Chance } from '../../engine/curve.ts'
import type { Ahead } from '../../engine/lookahead.ts'
import type { ReactNode } from 'react'
import { hasList, type Runway } from '../../engine/runway.ts'
import { missingCopy } from '../../ui/coverage.ts'
import type { Planner } from '../../data/planner.ts'
import { baselineCopy, countedCopy, curveCopy, lastGameCopy, optionsCopy, recordNote, ROLE_NAMES } from './copy.ts'
import { gamesAheadCopy, orderCopy, poolCopy } from './look-ahead-copy.ts'
import { LookAheadNote } from './LookAheadNote.tsx'
import { numberCopy } from './practice-copy.ts'
import './Panel.css'

interface Props {
  runway: Runway
  game: number
  /** Who makes the pick of this role in this game: in a real series it can be another player. */
  picker?: string
  /** It is a plan, so it speaks of now and of all the data. A replay is past, and knows only what was known then. */
  isPlan?: boolean
  /** What would be left in each game. Not where the picks are a fact. */
  ahead?: (Ahead | null)[]
  chance: (options: number) => Chance | null
  planner: Planner
  championName: (id: string) => string
  /** Opens the pool, to add, remove or mark champions. Not where pools are only read. */
  onPool?: () => void
  /** What to practice, only for a player of ours. */
  practice?: ReactNode
  /** What somebody marked to practice for a player of the opponent. */
  marked?: ReactNode
  onClose: () => void
}

/** Everything behind the big number of a runway. */
export function RunwayPanel(props: Props) {
  const { runway, game, picker, isPlan = false, ahead, chance, planner, championName, onPool, practice, marked, onClose } = props
  const { starter, record, lights, edited } = runway
  const note = recordNote(record, starter, planner.coverage)
  const last = record === 'known' || record === 'small-sample' ? lastGameCopy(starter, planner.coverage) : null
  const then = ahead ? gamesAheadCopy(ahead, edited) : null
  const pool = ahead ? poolCopy(planner, starter) : null
  const order = ahead ? orderCopy(planner, starter, championName) : []
  const missing = isPlan && starter.windowGames > 0 ? missingCopy(planner.coverage) : ''
  const said = { past: !isPlan, picker: picker === undefined || picker === starter.player ? null : picker }
  const toPool = lights.length > 0 || edited ? 'Edit this pool' : 'Add champions'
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
      {/* Over the list, the number says what is there: the same words before and after marking a champion. */}
      {note && <p className="card__state">{practice ? note.replace(/ This runway starts empty\.$/, '') : note}</p>}
      {practice ? (
        <>
          <p className="card__text card__number">
            {numberCopy(runway, game, championName)}{' '}
            {/* Over the list: under it, it would be far below. */}
            <button type="button" className="link" onClick={onPool}>
              {toPool}
            </button>
          </p>
          {practice}
        </>
      ) : (
        (lights.length > 0 || edited || runway.picked) && (
          <p className="card__text">{optionsCopy(runway, game, championName, said)}</p>
        )
      )}
      {marked}
      {record === 'known' && (
        <>
          <p className="card__text">{curveCopy(runway, chance)}</p>
          <p className="card__text">
            {countedCopy(runway, planner, isPlan)} {baselineCopy(starter.role, planner)}
          </p>
        </>
      )}
      {last && <p className="card__text">{last}</p>}
      {missing && <p className="card__text">{missing}</p>}
      {record !== 'known' && hasList(starter) && <p className="card__text">{curveCopy(runway, chance)}</p>}
      {record === 'small-sample' && !hasList(starter) && (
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
          {then && <LookAheadNote planner={planner} />}
        </div>
      )}
      {onPool && !practice && (
        <div className="card__actions">
          <button type="button" className="button" onClick={onPool}>
            {toPool}
          </button>
        </div>
      )}
    </section>
  )
}
