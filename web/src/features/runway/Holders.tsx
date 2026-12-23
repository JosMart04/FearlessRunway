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

/** Every player of both teams with this champion among their lights. */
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

/** Who is comfortable on a champion, with the games behind it one click away. */
export function Holders({ holders, championId, loadGames }: Props) {
  if (holders.length === 0) return null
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
