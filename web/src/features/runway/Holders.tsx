import type { Dataset } from '../../data/load.ts'
import { SIDES, type Light, type Lineups, type Side, type Starter } from '../../engine/types.ts'
import { winsCopy } from '../scout/player-picks.ts'
import { date, plural, ROLE_NAMES } from './copy.ts'
import { Evidence } from './Evidence.tsx'

export interface Holder {
  team: Side
  starter: Starter
  light: Light
}

/** Every player of both teams with this champion among their lights, also the ones who have to practice it. */
export const holdersIn = (lineups: Lineups, championId: string): Holder[] =>
  SIDES.flatMap((team) =>
    lineups[team].starters.flatMap((starter) =>
      starter.lights
        .filter((light) => light.championId === championId)
        .map((light) => ({ team, starter, light })),
    ),
  )

interface Props {
  holders: Holder[]
  championId: string
  loadGames: Dataset['loadGames']
}

/** Who is comfortable on a champion, with the games behind it one click away. Who has to practice it goes apart. */
export function Holders({ holders, championId, loadGames }: Props) {
  const comfortable = holders.filter(({ light }) => !light.practice)
  const learning = holders.filter(({ light }) => light.practice)
  return (
    <>
      {learning.length > 0 && (
        <div className="card__part">
          <h3>To practice</h3>
          <ul>
            {learning.map(({ team, starter }) => (
              <li key={`${team}${starter.role}`} className={`card__holder card__holder--${team}`}>
                <strong>{starter.player ?? ROLE_NAMES[starter.role]}</strong> added by you, and not a comfort pick
              </li>
            ))}
          </ul>
        </div>
      )}
      {comfortable.length > 0 && <Comfortable holders={comfortable} {...{ championId, loadGames }} />}
    </>
  )
}

function Comfortable({ holders, championId, loadGames }: Props) {
  return (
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
                {plural(light.games, 'game')}, {light.wins && `${winsCopy(light.wins, light.games)}, `}last on{' '}
                {date(light.lastPlayed)}
              </>
            )}
            {light.marked && ', highlighted by you'}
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
}
