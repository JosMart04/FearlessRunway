import type { ComponentProps, ReactNode } from 'react'
import type { Planner } from '../../data/planner.ts'
import type { Ahead } from '../../engine/lookahead.ts'
import type { Runway } from '../../engine/runway.ts'
import type { Lineups, Role, Side } from '../../engine/types.ts'
import { useMatch } from '../../ui/useMatch.ts'
import type { Focus } from './focus.ts'
import { Lane, rowsOf, type Perspective } from './Lane.tsx'
import type { GameViews } from './wave.ts'

type LaneProps = ComponentProps<typeof Lane>

const WIDE: Perspective = { narrow: 5, lean: 5 }
/** In narrower lanes the names need the width more. */
const LAPTOP: Perspective = { narrow: 3.5, lean: 5 }
/** Rows of lights of the longest real pool, with the place of a pick from outside. */
const USUAL_ROWS = 8
const SMALL: Perspective = { narrow: 1.5, lean: 3 }

interface Props {
  lineups: Lineups
  planner: Planner
  /** Every runway of every game: views[game][side][lane]. */
  views: GameViews[]
  game: number
  contested: ReadonlySet<string>
  championName: (id: string) => string
  selected: Focus | null
  /** The same runways if the focused champion were played or banned now. */
  previews?: GameViews[] | null
  /** What each lane looked like before the last change, while it is being shown. */
  waveOf: (side: Side, index: number) => LaneProps['wave']
  /** Games with a pick or a ban that no longer holds. */
  broken?: ReadonlySet<number>
  onGame: (game: number) => void
  onActivate: LaneProps['onActivate']
  onHover?: LaneProps['onHover']
  onDragStart?: LaneProps['onDragStart']
  onFill?: (side: Side, role: Role) => void
  /** What would be left of each lane in each game, by Look ahead. */
  aheadOf?: (side: Side, index: number) => (Ahead | null)[] | null
  /** Also in a row under the games, where it fits. In a plan it is next to the big number, and in the panel. */
  aheadRow?: boolean
  /** Nothing is planned: five numbers that are the same say nothing yet. */
  isBlank?: boolean
  outsideText?: string
  /** Who really made the pick of a role in this game, when it was not the player of now. */
  thatDayOf?: (side: Side, role: Role) => string | null
  /** Under the games, only on small screens. */
  message?: ReactNode
  /** On both sides of the games. Without them, the games take the whole row. */
  before?: ReactNode
  after?: ReactNode
}

/**
 * Whether the row of Look ahead fits without hiding a light. A phone scrolls, and a low screen has every
 * pixel taken: there it is next to the big number, and in the panel of each player.
 */
export function useAheadRoom({ us, them }: Lineups): boolean {
  const isPhone = useMatch('(width < 760px)')
  const isTall = useMatch('(width >= 1440px) and (height >= 880px)')
  const isMiddle = useMatch('(width >= 1240px) and (height >= 760px)')
  const rows = Math.max(...[...us.starters, ...them.starters].map(rowsOf))
  return isPhone || isTall || (isMiddle && rows <= USUAL_ROWS)
}

/** Both teams face to face, with the games of the series between them. */
export function Stage(props: Props) {
  const { lineups, planner, views, game, contested, championName, selected, previews, waveOf } = props
  const { broken, onGame, onActivate, onHover, onDragStart, onFill, aheadOf, outsideText, thatDayOf, message } = props
  const { before, after, aheadRow = false, isBlank = false } = props

  const isSmall = useMatch('(width < 1440px)')
  const isWide = useMatch('(width >= 1600px)')
  const perspective = isSmall ? SMALL : isWide ? WIDE : LAPTOP

  const hasRoom = useAheadRoom(lineups) && aheadRow

  const block = (side: Side) => (
    <div className={`block block--${side}`}>
      <h2 className="block__team">{lineups[side].name}</h2>
      <div className="block__lanes">
        {views[game]![side].map((runway: Runway, index) => {
          const { role } = runway.starter
          return (
            <Lane
              key={role}
              {...{ runway, game, index, perspective, contested, planner, championName, selected }}
              {...{ onActivate, onDragStart, onHover, outsideText }}
              games={views.map((view) => view[side][index]!)}
              thatDay={thatDayOf?.(side, role)}
              ahead={aheadOf?.(side, index) ?? null}
              hasAheadRow={hasRoom}
              isBlank={isBlank}
              onFill={onFill && (() => onFill(side, role))}
              preview={
                previews
                  ? {
                      runway: previews[game]![side][index]!,
                      games: previews.map((view) => view[side][index]!),
                    }
                  : null
              }
              wave={waveOf(side, index)}
            />
          )
        })}
      </div>
    </div>
  )

  const games = (
    <div className="games">
      <nav className="games__list" aria-label="Games of the series">
        {views.map((_, index) => (
          <button
            key={index}
            type="button"
            className={`games__game ${broken?.has(index) ? 'games__game--conflict' : ''}`}
            aria-current={index === game ? 'step' : undefined}
            title={`Press ${index + 1}`}
            onClick={() => onGame(index)}
          >
            Game {index + 1}
            {broken?.has(index) && <span aria-label=", a pick or ban no longer holds">!</span>}
          </button>
        ))}
      </nav>
      {/* The draft says it too, but on small screens the draft is far below. */}
      <p className="games__message" aria-hidden="true">
        {message}
      </p>
    </div>
  )

  return (
    <main className="stage">
      {block('them')}
      {before || after ? (
        <div className="games-row">
          <div className="games-row__side">{before}</div>
          {games}
          <div className="games-row__side games-row__side--right">{after}</div>
        </div>
      ) : (
        games
      )}
      {block('us')}
    </main>
  )
}
