import { useContext, type Ref } from 'react'
import type { Dataset } from '../../data/load.ts'
import { hasGames } from '../../engine/champions.ts'
import type { Edit } from '../../engine/crew.ts'
import type { Chance } from '../../engine/curve.ts'
import type { Action, Applied, Cost, ProPicks } from '../../engine/decision.ts'
import type { GameDraft } from '../../engine/series.ts'
import type { LightState, Runway } from '../../engine/runway.ts'
import { otherSide, ROLES, SIDES, type ActionKind, type Lineups, type Role, type Side } from '../../engine/types.ts'
import {
  costCopy,
  costLines,
  curveCopy,
  nobodyCopy,
  prosCopy,
  refusalCopy,
  ROLE_NAMES,
  turnCopy,
  type PainCopy,
} from './copy.ts'
import { BanMark } from '../../ui/BanMark.tsx'
import { ChampionArt } from '../../ui/ChampionArt.tsx'
import { HelpContext } from '../../ui/help.ts'
import type { Focus } from './focus.ts'
import type { Spending } from './look-ahead-copy.ts'
import { Holders, holdersIn } from './Holders.tsx'
import './Panel.css'

type ChampionFocus = Extract<Focus, { kind: 'champion' }>

interface Props {
  focus: ChampionFocus
  name: string
  game: number
  /** What the draft says about the champion in this game. */
  state: LightState
  /** How it is in the draft of this game, also when an earlier game has made that impossible. */
  placed: ActionKind | null
  lineups: Lineups
  views: Record<Side, Runway[]>
  championName: (id: string) => string
  /** What would happen with each action. */
  play: Applied
  ban: Record<Side, Applied>
  /** What the draft waits for, which decides the main action, and the options it would take. */
  draft: GameDraft
  next: number | null
  action: Action
  /** Where the main action goes. Null when it cannot be done. */
  slot: number | null
  costs: Cost[]
  /** The same for playing it, while the draft waits for a ban. */
  playCosts: Cost[]
  /** The opponent often bans it, or nobody could check. Only of a champion of ours. */
  warning: { text: string; isBan: boolean; retry?: () => void } | null
  /** What Look ahead can say of it, and of the pool of the player. Empty in a replay. */
  spending: Spending[]
  /** In which roles pros pick it. */
  pros: ProPicks | undefined
  windowDays: number
  lastGame: number
  /** Chance of a comfort pick with some options left, for players with enough games. */
  chance: (options: number) => Chance | null
  /** Null when only one team is comfortable with it, or nobody is left to pick it. */
  pain: PainCopy | null
  loadGames: Dataset['loadGames']
  onTarget: (side: Side, role: Role | null) => void
  onPlay: () => void
  onBan: (side: Side) => void
  onRemove: () => void
  /** Where it is already picked, in this game or an earlier one, and how to get there. */
  picked: { game: number; onGo: () => void } | null
  /** What the coach says of this champion for one player. */
  onEdit: (side: Side, role: Role, edit: Edit) => void
  onClose: () => void
  mainAction: Ref<HTMLButtonElement>
}

export function ChampionPanel(props: Props) {
  const { focus, name, game, state, placed, lineups, views, championName, play, ban } = props
  const { draft, next, action, slot, costs, playCosts, warning, spending, pros, windowDays, lastGame, chance, pain } = props
  const { loadGames, onTarget, onPlay, onBan, onRemove, picked, onEdit, onClose, mainAction } = props
  const { side, role, championId } = focus
  const help = useContext(HelpContext)

  /** Nobody to name while nothing says who would play it. */
  const target = role && views[side].find((view) => view.starter.role === role)!
  const player = target && role ? (target.starter.player ?? ROLE_NAMES[role]) : null
  const replaces = target?.picked && target.picked !== championId ? championName(target.picked) : null
  const holders = holdersIn(lineups, championId)
  const takenOut = SIDES.flatMap((team) =>
    lineups[team].starters
      .filter((starter) => starter.removed?.some((light) => light.championId === championId))
      .map((starter) => ({ team, starter })),
  )

  const banTeam = action.kind === 'ban' ? action.side : null
  const waits = turnCopy(next, slot, draft, lineups)
  const own = playCosts.find(
    (cost) => cost.side === side && cost.role === role && cost.game === game + 1,
  )
  const playCost =
    target && role
      ? costCopy({ kind: 'pick', side, role, championId }, playCosts, game, lastGame, name, target)
      : null
  const nobody = hasGames(championId) && holders.every(({ light }) => light.practice) && takenOut.length === 0
  const { lost, regained } = costLines(costs, lastGame)
  const costLists = [
    { title: 'Options lost', lines: lost },
    { title: 'Options regained', lines: regained },
  ].filter(({ lines }) => lines.length > 0)
  const takenOutList = takenOut.length > 0 && (
    <div className="card__part">
      <h3>Removed by you</h3>
      <ul>
        {takenOut.map(({ team, starter }) => (
          <li key={`${team}${starter.role}`} className={`card__holder card__holder--${team}`}>
            <strong>{starter.player}</strong> It does not count, and its games are still in this data.{' '}
            <button type="button" className="link" onClick={() => onEdit(team, starter.role, 'add')}>
              Restore
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
  const playButton = (
    <button
      key="play"
      ref={banTeam ? undefined : mainAction}
      type="button"
      className={`button button--wide ${banTeam ? '' : 'button--main'}`}
      disabled={!play.ok}
      onClick={onPlay}
    >
      {replaces ? `Play it instead of ${replaces}` : player ? `Play it with ${player}` : 'Play it'}
    </button>
  )
  const banButton = (team: Side) => (
    <button
      key={team}
      ref={banTeam === team ? mainAction : undefined}
      type="button"
      className={`button ${banTeam ? 'button--wide' : ''} ${banTeam === team ? 'button--main' : ''}`}
      disabled={!ban[team].ok}
      onClick={() => onBan(team)}
    >
      {lineups[team].name} bans it
    </button>
  )

  return (
    <section className="card" aria-labelledby="card-title">
      <header className="card__head">
        <h2 id="card-title">
          <ChampionArt name={name} size={40} />
          {name}
        </h2>
        <button type="button" className="card__close" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>

      {focus.note && (
        <p className="card__state card__reason" tabIndex={-1}>
          {focus.note}
        </p>
      )}
      {state.kind === 'used' && (
        <p className="card__state">
          Played in Game {state.game + 1}. Gone for both teams for the rest of the series.
          {placed && ` Its ${placed} in Game ${game + 1} no longer holds.`}
        </p>
      )}
      {state.kind === 'banned' && <p className="card__state">Banned in Game {game + 1} only.</p>}
      {state.kind === 'picked' && <p className="card__state">Picked in Game {game + 1}.</p>}

      {warning && (
        <p className={warning.isBan ? 'card__warning' : 'card__text'} role="note">
          {warning.isBan && <BanMark />}
          <span>
            {warning.text}
            {warning.retry && (
              <>
                {' '}
                <button type="button" className="link" onClick={warning.retry}>
                  Try again
                </button>
              </>
            )}
          </span>
        </p>
      )}
      {/* What can be done with it, before everything that only informs: a low window shows no more than this. */}
      {(picked || placed) && (
        <div className="card__actions">
          {picked && (
            <button type="button" className="button button--wide" onClick={picked.onGo}>
              Go to its pick in Game {picked.game + 1}
            </button>
          )}
          {placed && (
            <button ref={mainAction} type="button" className="button button--wide" onClick={onRemove}>
              Remove it from Game {game + 1}
            </button>
          )}
        </div>
      )}

      {!hasGames(championId) && (
        <p className="card__text">
          No games in this data: it knows {name} only by name, so there is nothing to count.
        </p>
      )}
      {nobody && (
        <p className="card__text">
          {nobodyCopy(lineups)} {role && prosCopy(role, pros ?? {}, windowDays)}
        </p>
      )}

      {state.kind === 'available' && (
        <>
          {banTeam && <p className="card__cost">{costCopy(action, costs, game, lastGame, name, target)}</p>}
          {!banTeam && playCost && <p className="card__cost">{playCost}</p>}
          {!banTeam && own && target?.record === 'known' && (
            <p className="card__text">{curveCopy(target, chance, own.recorded)}</p>
          )}
          {!role && <p className="card__cost">Nothing in this data says who would play it. Choose the role.</p>}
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

          {waits && <p className="card__turn">{waits}</p>}
          <div className="card__actions">
            {banTeam ? (
              <>
                {banButton(banTeam)}
                {playButton}
                {play.ok && playCost && <p className="card__text">{playCost}</p>}
                {banButton(otherSide(banTeam))}
              </>
            ) : (
              <>
                {playButton}
                {!play.ok && <p className="card__text">{refusalCopy(play.reason, player ?? '')}</p>}
                {SIDES.map(banButton)}
              </>
            )}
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
      {spending.length > 0 && (
        <div className="card__part card__ahead">
          <h3>{spending[0]!.isMain ? 'How early it goes' : 'How often it was picked'}</h3>
          {spending.map(({ text, isMain, hasTest }) => (
            <p key={text}>
              {isMain ? <strong>{text}</strong> : text}
              {hasTest && help && (
                <>
                  {' '}
                  <button type="button" className="link" onClick={help.openTest}>
                    See the test
                  </button>
                </>
              )}
            </p>
          ))}
        </div>
      )}
      <Holders {...{ holders, championId, loadGames }} />
      {takenOutList}
    </section>
  )
}
