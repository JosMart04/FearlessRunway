import { isMilder, type Runway } from '../../engine/runway.ts'
import { LEVEL_NAMES, yoursTitle } from './copy.ts'
import './CountStrip.css'

interface Props {
  /** The runway of one player in every game. */
  games: Runway[]
  game: number
}

/** How many options one player has in each game, at their turn: the strip of the runway, with room for its words. */
export function CountStrip({ games, game }: Props) {
  return (
    <ol className="count-strip" aria-label="Options in each game">
      {games.map((view, index) => {
        const level = LEVEL_NAMES[view.level]
        return (
          <li
            key={index}
            className={`count-strip__game count-strip__game--${view.level} ${isMilder(view) ? 'count-strip__game--yours' : ''}`}
            aria-current={index === game ? 'step' : undefined}
            title={isMilder(view) ? yoursTitle(view) : undefined}
          >
            <span>
              <span className="visually-hidden">Game </span>
              {index + 1}
            </span>
            <strong>
              <span className="visually-hidden">: </span>
              {view.options}
              {level && <span className="visually-hidden">, {level.toLowerCase()}</span>}
            </strong>
          </li>
        )
      })}
    </ol>
  )
}
