import type { Dataset } from '../../data/load.ts'
import type { Coverage } from '../../data/planner.ts'
import type { FiveGames, Replay } from '../../data/replay.ts'
import { isComfort, LAST_TURN, type Moment, type RecapTeam } from '../../engine/replay.ts'
import type { LightState, Runway } from '../../engine/runway.ts'
import { SIDES, type Lineups, type Side } from '../../engine/types.ts'
import { date } from '../../ui/format.ts'
import { LightMark } from '../../ui/LightMark.tsx'
import { Holders, holdersIn } from '../runway/Holders.tsx'
import type { GameViews } from '../runway/wave.ts'
import '../runway/Panel.css'
import { leaguesCopy, leagueSoFar, referenceCopy, winnerCopy } from './copy.ts'

const Marks = ({ day }: { day: string }) => (
  <ul className="tally__marks">
    <li>
      <LightMark state={{ kind: 'picked' }} />
      <span>
        <strong>Comfort pick:</strong> 2 or more pro games on it in the year before {date(day)}.
      </span>
    </li>
    <li>
      <LightMark state={{ kind: 'picked' }} outside />
      <span>
        <strong>Not a comfort pick:</strong> fewer than that in this data.
      </span>
    </li>
  </ul>
)

interface TallyProps {
  replay: Replay
  moment: Moment
  recap: RecapTeam[]
  views: GameViews[]
}

/** Comfort picks of both teams so far, game by game. */
export function Tally({ replay, moment, recap, views }: TallyProps) {
  const { game, turns } = moment
  const cell = (side: Side, index: number) => {
    if (index > game) return null
    if (index < game || turns === LAST_TURN) {
      return { comfort: recap.find((one) => one.side === side)!.comfort[index]!, picks: 5 }
    }
    const picked = views[game]![side].filter((view: Runway) => view.picked !== null)
    return picked.length === 0 ? null : { comfort: picked.filter(isComfort).length, picks: picked.length }
  }
  return (
    <section className="tally" aria-labelledby="tally-title">
      <h2 id="tally-title">Comfort picks so far</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">Game</span>
            </th>
            {SIDES.map((side, index) => (
              <th key={side} scope="col" className={`tally__team tally__team--${side}`}>
                {replay.teams[index]!.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {replay.games.map((_, index) => (
            <tr key={index} aria-current={index === game ? 'step' : undefined}>
              <th scope="row">Game {index + 1}</th>
              {SIDES.map((side) => {
                const count = cell(side, index)
                return (
                  <td key={side}>
                    {count && (
                      <>
                        <b>{count.comfort}</b> of {count.picks}
                      </>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p>League until that day: a comfort pick {leagueSoFar(replay.curve)} times.</p>
      <Marks day={replay.day} />
      <p>
        Pools, medians and percentages are the ones of {date(replay.day)}, from {leaguesCopy(replay)}.
      </p>
    </section>
  )
}

/** What the table of the whole series counts, and what it cannot say. */
export function RecapNotes({ replay, fiveGames, coverage }: { replay: Replay; fiveGames: FiveGames; coverage: Coverage }) {
  return (
    <section className="tally" aria-labelledby="notes-title">
      <h2 id="notes-title">How to read it</h2>
      <p>
        <strong>The number</strong> is how many comfort champions the player had left before that game.
        Bans in that game are not subtracted.
      </p>
      <Marks day={replay.day} />
      <p>
        <strong>{winnerCopy(replay)}</strong> Results and comfort picks stand side by side here. One does
        not explain the other.
      </p>
      <p>
        <strong>The last row.</strong> {referenceCopy(replay, fiveGames, coverage)}
      </p>
    </section>
  )
}

interface PlayedProps {
  championId: string
  name: string
  game: number
  /** What the draft says of the champion at this moment. Undefined while it is still there. */
  state: LightState | undefined
  lineups: Lineups
  views: GameViews
  day: string
  loadGames: Dataset['loadGames']
  onClose: () => void
}

/** A champion of the series: what happened to it, and who was comfortable on it that day. */
export function PlayedChampion(props: PlayedProps) {
  const { championId, name, game, state, lineups, views, day, loadGames, onClose } = props
  const holders = holdersIn(lineups, championId)
  const picker = SIDES.flatMap((side) => views[side]).find((view) => view.picked === championId)
  const what = (() => {
    if (picker) {
      const kind = isComfort(picker) ? 'a comfort pick' : 'not a comfort pick'
      return `${picker.starter.player} picked it in Game ${game + 1}: ${kind}.`
    }
    if (!state) return `Still there at this point of Game ${game + 1}.`
    if (state.kind === 'banned') return `Banned in Game ${game + 1} only.`
    return state.kind === 'used'
      ? `Played in Game ${state.game + 1}. Gone for both teams for the rest of the series.`
      : ''
  })()
  return (
    <section className="card" aria-labelledby="card-title">
      <header className="card__head">
        <h2 id="card-title">{name}</h2>
        <button type="button" className="card__close" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>
      <p className="card__state">{what}</p>
      {holders.length === 0 && (
        <p className="card__text">
          Not a comfort pick for any of the ten players on {date(day)}.
        </p>
      )}
      <Holders {...{ holders, championId, loadGames }} />
    </section>
  )
}
