import type { ComponentProps, ReactNode } from 'react'
import type { Planner } from '../../data/planner.ts'
import type { Runway } from '../../engine/runway.ts'
import type { Lineups, Role, Side } from '../../engine/types.ts'
import { useMatch } from '../../ui/useMatch.ts'
import type { Focus } from './focus.ts'
import { Lane, type Perspective } from './Lane.tsx'
import type { GameViews } from './wave.ts'

type LaneProps = ComponentProps<typeof Lane>

const WIDE: Perspective = { narrow: 5, lean: 5 }
/** In narrower lanes the names need the width more. */
const LAPTOP: Perspective = { narrow: 3.5, lean: 5 }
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
  outsideText?: string
  /** Under the games, only on small screens. */
  message?: ReactNode
  /** On both sides of the games. Without them, the games take the whole row. */
  before?: ReactNode
  after?: ReactNode
}

/** Both teams face to face, with the games of the series between them. */
export function Stage(props: Props) {
  const { lineups, planner, views, game, contested, championName, selected, previews, waveOf } = props
  const { broken, onGame, onActivate, onHover, onDragStart, onFill, outsideText, message, before, after } = props

  const isSmall = useMatch('(width < 1440px)')
  const isWide = useMatch('(width >= 1600px)')
  const perspective = isSmall ? SMALL : isWide ? WIDE : LAPTOP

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
