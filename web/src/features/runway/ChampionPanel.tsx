import type { Ref } from 'react'
import type { Applied } from '../../engine/decision.ts'
import type { LightState, Runway } from '../../engine/runway.ts'
import { ROLES, SIDES, type Lineups, type Role, type Side } from '../../engine/types.ts'
import { date, plural, refusalCopy, ROLE_NAMES } from './copy.ts'
import type { Focus } from './focus.ts'
import './Panel.css'

type ChampionFocus = Extract<Focus, { kind: 'champion' }>

interface Props {
  focus: ChampionFocus
  name: string
  game: number
  /** What the draft says about the champion in this game. */
  state: LightState
  lineups: Lineups
  views: Record<Side, Runway[]>
  championName: (id: string) => string
  /** What would happen with each action. */
  play: Applied
  ban: Record<Side, Applied>
  /** The turn chosen in the draft is a ban: banning becomes the main action. */
  banTurn: Side | null
  onTarget: (side: Side, role: Role) => void
  onPlay: () => void
  onBan: (side: Side) => void
  onRemove: () => void
  onClose: () => void
  mainAction: Ref<HTMLButtonElement>
}

export function ChampionPanel(props: Props) {
  const { focus, name, game, state, lineups, views, championName, play, ban, banTurn } = props
  const { onTarget, onPlay, onBan, onRemove, onClose, mainAction } = props
  const { side, role, championId } = focus

  const target = views[side].find((view) => view.starter.role === role)!
  const player = target.starter.player ?? ROLE_NAMES[role]
  const replaces = target.picked && target.picked !== championId ? championName(target.picked) : null
  const inDraft = state.kind === 'picked' || state.kind === 'banned'
  const holders = SIDES.flatMap((team) =>
    lineups[team].starters.flatMap((starter) =>
      starter.lights
        .filter((light) => light.championId === championId)
        .map((light) => ({ team, starter, light })),
    ),
  )

  return (
    <section className="card" aria-labelledby="card-title">
      <header className="card__head">
        <h2 id="card-title">{name}</h2>
        <button type="button" className="card__close" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>

      {state.kind === 'used' && (
        <p className="card__state">
          Played in Game {state.game + 1}. Gone for both teams for the rest of the series.
        </p>
      )}
      {state.kind === 'banned' && <p className="card__state">Banned in Game {game + 1} only.</p>}
      {state.kind === 'picked' && <p className="card__state">Picked in Game {game + 1}.</p>}

      {holders.length > 0 ? (
        <ul className="card__holders">
          {holders.map(({ team, starter, light }) => (
            <li key={`${team}${starter.role}`} className={`card__holder card__holder--${team}`}>
              <strong>{starter.player}</strong> {plural(light.games, 'game')}, last on{' '}
              {date(light.lastPlayed)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="card__text">Not a comfort pick for anyone in this matchup.</p>
      )}

      {state.kind === 'available' && (
        <>
          <div className="card__target" role="group" aria-label="Team that plays it">
            {SIDES.map((team) => (
              <button
                key={team}
                type="button"
                className={`chip chip--${team}`}
                aria-pressed={team === side}
                onClick={() => onTarget(team, role)}
              >
                {lineups[team].name}
              </button>
            ))}
          </div>
          <div className="card__target" role="group" aria-label="Role that plays it">
            {ROLES.map((option) => (
              <button
                key={option}
                type="button"
                className="chip"
                aria-pressed={option === role}
                onClick={() => onTarget(side, option)}
              >
                {ROLE_NAMES[option]}
              </button>
            ))}
          </div>

          <div className="card__actions">
            <button
              ref={banTurn ? undefined : mainAction}
              type="button"
              className={`button ${banTurn ? '' : 'button--main'}`}
              disabled={!play.ok}
              onClick={onPlay}
            >
              {replaces ? `Play it instead of ${replaces}` : `Play it with ${player}`}
            </button>
            {!play.ok && <p className="card__text">{refusalCopy(play.reason, player)}</p>}
            {SIDES.map((team) => (
              <button
                key={team}
                ref={banTurn === team ? mainAction : undefined}
                type="button"
                className={`button ${banTurn === team ? 'button--main' : ''}`}
                disabled={!ban[team].ok}
                onClick={() => onBan(team)}
              >
                {lineups[team].name} bans it
              </button>
            ))}
          </div>
        </>
      )}
      {inDraft && (
        <div className="card__actions">
          <button ref={mainAction} type="button" className="button" onClick={onRemove}>
            Remove it from Game {game + 1}
          </button>
        </div>
      )}
    </section>
  )
}
