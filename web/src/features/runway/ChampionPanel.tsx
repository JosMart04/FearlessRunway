import type { Ref } from 'react'
import type { Dataset } from '../../data/load.ts'
import { hasGames } from '../../engine/champions.ts'
import type { Edit } from '../../engine/crew.ts'
import type { Chance } from '../../engine/curve.ts'
import type { Action, Applied, Cost } from '../../engine/decision.ts'
import type { LightState, Runway } from '../../engine/runway.ts'
import { ROLES, SIDES, type Lineups, type Role, type Side } from '../../engine/types.ts'
import {
  costCopy,
  costLines,
  curveCopy,
  date,
  nobodyCopy,
  plural,
  refusalCopy,
  ROLE_NAMES,
  type PainCopy,
} from './copy.ts'
import { Evidence } from './Evidence.tsx'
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
  /** The main action and the lights it would turn off. */
  action: Action
  costs: Cost[]
  lastGame: number
  /** Chance of a comfort pick with some options left, for players with enough games. */
  chance: (options: number) => Chance | null
  /** Null when only one team is comfortable with it, or nobody is left to pick it. */
  pain: PainCopy | null
  loadGames: Dataset['loadGames']
  onTarget: (side: Side, role: Role) => void
  onPlay: () => void
  onBan: (side: Side) => void
  onRemove: () => void
  /** What the coach says of this champion for one player. */
  onEdit: (side: Side, role: Role, edit: Edit) => void
  onClose: () => void
  mainAction: Ref<HTMLButtonElement>
}

export function ChampionPanel(props: Props) {
  const { focus, name, game, state, lineups, views, championName, play, ban, banTurn } = props
  const { action, costs, lastGame, chance, pain, loadGames } = props
  const { onTarget, onPlay, onBan, onRemove, onEdit, onClose, mainAction } = props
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

  const takenOut = SIDES.flatMap((team) =>
    lineups[team].starters
      .filter((starter) => starter.removed?.some((light) => light.championId === championId))
      .map((starter) => ({ team, starter })),
  )

  const own = costs.find(
    (cost) => cost.side === side && cost.role === role && cost.game === game + 1,
  )
  const { lost, regained } = costLines(costs, lastGame)
  const costLists = [
    { title: 'Options lost', lines: lost },
    { title: 'Options regained', lines: regained },
  ].filter(({ lines }) => lines.length > 0)
  const holderList = holders.length > 0 && (
    <div className="card__part">
      <h3>Who is comfortable on it</h3>
      <ul>
        {holders.map(({ team, starter, light }) => (
          <li key={`${team}${starter.role}`} className={`card__holder card__holder--${team}`}>
            <strong>{starter.player ?? ROLE_NAMES[starter.role]}</strong>{' '}
            {light.games === null || light.lastPlayed === null ? (
              'added by you'
            ) : (
              <>
                {plural(light.games, 'game')}, last on {date(light.lastPlayed)}
              </>
            )}
            {light.marked && ', marked by you'}
            {light.games !== null && (
              <Evidence
                key={championId}
                load={loadGames}
                playerId={starter.playerId!}
                championId={championId}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  )
  const takenOutList = takenOut.length > 0 && (
    <div className="card__part">
      <h3>Removed by you</h3>
      <ul>
        {takenOut.map(({ team, starter }) => (
          <li key={`${team}${starter.role}`} className={`card__holder card__holder--${team}`}>
            <strong>{starter.player}</strong> It does not count, and its games are still on record.{' '}
            <button type="button" className="link" onClick={() => onEdit(team, starter.role, 'add')}>
              Restore
            </button>
          </li>
        ))}
      </ul>
    </div>
  )

  return (
    <section className="card" aria-labelledby="card-title">
      <header className="card__head">
        <h2 id="card-title">{name}</h2>
        <button type="button" className="card__close" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>

      {focus.note && <p className="card__state">{focus.note}</p>}
      {state.kind === 'used' && (
        <p className="card__state">
          Played in Game {state.game + 1}. Gone for both teams for the rest of the series.
        </p>
      )}
      {state.kind === 'banned' && <p className="card__state">Banned in Game {game + 1} only.</p>}
      {state.kind === 'picked' && <p className="card__state">Picked in Game {game + 1}.</p>}

      {!hasGames(championId) && (
        <p className="card__text">
          No games in the data: it knows {name} only by name, so there is nothing to count.
        </p>
      )}
      {hasGames(championId) && holders.length === 0 && takenOut.length === 0 && (
        <p className="card__text">{nobodyCopy(lineups)}</p>
      )}

      {state.kind === 'available' && (
        <>
          <p className="card__cost">{costCopy(action, costs, game, lastGame, name, target)}</p>
          {own && target.record === 'known' && (
            <p className="card__text">{curveCopy(target, chance, own.recorded)}</p>
          )}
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

          {costLists.map(({ title, lines }) => (
            <div key={title} className="card__part">
              <h3>{title}</h3>
              <ul>
                {lines.map((line) => (
                  <li key={line.key} className={`card__holder card__holder--${line.side}`}>
                    <strong>{line.runway}</strong> {line.change}
                    {line.alert && (
                      <span className={`card__alert card__alert--${line.alert.level}`}>
                        {line.alert.text}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {pain && (
            <div className="card__part">
              <h3>Contested</h3>
              <p>{pain.intro}</p>
              <ul className="card__chances">
                {pain.lines.map((line) => (
                  <li key={line.key} className={`card__holder card__holder--${line.side}`}>
                    <strong>{line.runway}</strong> {line.change}
                  </li>
                ))}
              </ul>
              <p>
                <strong>{pain.summary}</strong> {pain.source}
              </p>
            </div>
          )}
        </>
      )}
      {holderList}
      {takenOutList}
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
