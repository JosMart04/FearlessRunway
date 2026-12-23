import type { Planner } from '../../data/planner.ts'
import type { Player } from '../../data/players.ts'
import type { Count } from '../../data/scout.ts'
import { ROLES, type Role, type Starter } from '../../engine/types.ts'

export interface PlayerPick {
  championId: string
  games: number
  wins: Count
  lastPlayed: string
  /** How often pros picked it in the same role and days, out of every pick of the role. */
  league: Count
}

export interface PlayerPicks {
  /** The role of those games. Not always the one that the player has now. */
  role: Role
  /** Every game of the player in the last 365 days. */
  games: number
  picks: PlayerPick[]
}

/** What fits next to the other four, and what a ban can do something about. */
const SHOWN = 5

/** The comfort picks that one player used most, on any team. Null without any game to count. */
export function picksOf(
  { playerId }: Pick<Starter, 'playerId'>,
  players: ReadonlyMap<string, Player>,
  { champions }: Pick<Planner, 'champions'>,
): PlayerPicks | null {
  const player = playerId === null ? undefined : players.get(playerId)
  if (!player?.role || player.champions.length === 0) return null
  const at = ROLES.indexOf(player.role)
  const picked = new Map(champions.map(({ id, picks }) => [id, picks?.[at] ?? 0]))
  const all = [...picked.values()].reduce((sum, times) => sum + times, 0)
  return {
    role: player.role,
    games: player.windowGames,
    picks: player.champions
      .toSorted((a, b) => b.games - a.games || (a.lastPlayed < b.lastPlayed ? 1 : -1))
      .slice(0, SHOWN)
      .map(({ championId, games, wins, lastPlayed }) => ({
        championId,
        games,
        wins,
        lastPlayed,
        league: [picked.get(championId) ?? 0, all],
      })),
  }
}

/** "won 1 of 6". Empty where the file does not have it. */
export const winsCopy = (wins: Count | undefined): string =>
  wins === undefined ? '' : wins[1] === 0 ? 'no valid results' : `won ${wins[0]} of ${wins[1]}`
