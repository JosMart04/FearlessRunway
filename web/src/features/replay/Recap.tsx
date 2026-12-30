import type { FiveGames, Replay } from '../../data/replay.ts'
import type { RecapTeam } from '../../engine/replay.ts'
import type { Side } from '../../engine/types.ts'
import { percent, ROLE_NAMES } from '../../ui/format.ts'
import { LightMark } from '../../ui/LightMark.tsx'

interface Props {
  replay: Replay
  recap: RecapTeam[]
  fiveGames: FiveGames
  championName: (id: string) => string
  onGame: (game: number) => void
}

/** The whole series: what each player could choose from before each game, and what they picked. */
export function Recap({ replay, recap, fiveGames, championName, onGame }: Props) {
  const { games } = replay
  const nameOf = (side: Side) => replay.teams[side === 'us' ? 0 : 1].name
  return (
    <main className="recap">
      <table>
        <caption className="visually-hidden">
          Comfort champions left before each game, without its bans, and the champion picked
        </caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">Player</span>
            </th>
            {games.map(({ winner }, game) => (
              <th key={game} scope="col">
                <button type="button" onClick={() => onGame(game)}>
                  Game {game + 1}
                </button>
                <span className={`recap__winner recap__winner--${winner}`}>{nameOf(winner)} won</span>
              </th>
            ))}
          </tr>
        </thead>
        {/* The same order as the runways: the rival on top. */}
        {recap.toReversed().map(({ side, players, comfort }) => (
          <tbody key={side} className={`recap__team recap__team--${side}`}>
            <tr className="recap__total">
              <th scope="rowgroup">{nameOf(side)}</th>
              {comfort.map((count, game) => (
                <td key={game}>
                  <strong>{count} of 5</strong> comfort<span className="recap__wide"> picks</span>
                </td>
              ))}
            </tr>
            {players.map(({ runway: { starter }, picks }) => (
              <tr key={starter.role}>
                <th scope="row">
                  <strong>{ROLE_NAMES[starter.role]}</strong> <span>{starter.player}</span>
                  <small> from {starter.windowGames} games</small>
                </th>
                {picks.map(({ championId, before, comfort }, game) => (
                  <td key={game} className={comfort ? '' : 'recap__other'}>
                    <span className="recap__pick">
                      <b>{before}</b>
                      <LightMark state={{ kind: 'picked' }} outside={!comfort} />
                      <span className="recap__champion">{championName(championId)}</span>
                      <span className="visually-hidden">{comfort ? 'comfort pick' : 'not a comfort pick'}</span>
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
        <tfoot>
          <tr>
            <th scope="row">
              {fiveGames.series} series
              <small> players with {fiveGames.minimumGames}+ games</small>
            </th>
            {games.map((_, game) => (
              <td key={game}>
                <strong>{percent(fiveGames.comfort[game]! / fiveGames.picks)}</strong> comfort
                <span className="recap__wide"> picks</span>
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </main>
  )
}
