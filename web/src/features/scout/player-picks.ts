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
  /** The first five, for the whole list. */
  picks: PlayerPick[]
  /** Every comfort pick, from more games to fewer, then from the latest one, then by name. */
  all: PlayerPick[]
}

/** What fits next to the other four, and what a ban can do something about. */
const SHOWN = 5
/** What fits of each player in what goes to the meeting. */
const FIRST = 3

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** Every pick of the pros in one role. */
const picksIn = (champions: Planner['champions'], role: number) =>
  champions.reduce((sum, { picks }) => sum + (picks?.[role] ?? 0), 0)

/** The same when it is one number for the five roles, so it can be said once. Null when each one has its own. */
export function picksOfEachRole({ champions }: Pick<Planner, 'champions'>): number | null {
  const [first, ...others] = ROLES.map((_, role) => picksIn(champions, role))
  return others.every((picks) => picks === first) ? first! : null
}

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
  const all = picksIn(champions, at)
  const names = new Map(champions.map(({ id, name }) => [id, name]))
  const picks = player.champions
    // By name when the games and the day are the same. Without a tie, each browser put them in an order of its own.
    .toSorted(
      (a, b) =>
        b.games - a.games ||
        compare(b.lastPlayed, a.lastPlayed) ||
        compare(names.get(a.championId) ?? '', names.get(b.championId) ?? ''),
    )
    .map(({ championId, games, wins, lastPlayed }): PlayerPick => ({
      championId,
      games,
      wins,
      lastPlayed,
      league: [picked.get(championId) ?? 0, all],
    }))
  return { role: player.role, games: player.windowGames, picks: picks.slice(0, SHOWN), all: picks }
}

/**
 * The first picks of a player, and the ones left out with as many games as the last of them. Those are not
 * behind the others: cutting there without a word would say that they are.
 */
export function firstPicks(all: PlayerPick[], shown = FIRST): { first: PlayerPick[]; level: PlayerPick[] } {
  const first = all.slice(0, shown)
  const least = first.at(-1)?.games
  return { first, level: all.slice(shown).filter(({ games }) => games === least) }
}

/** "won 1 of 6", and how many of the games are not in that count. Empty where the file does not have it. */
export function winsCopy(wins: Count | undefined, games: number): string {
  if (wins === undefined) return ''
  const [won, decided] = wins
  return decided === 0 ? 'no valid results' : `won ${won} of ${decided}${undecidedCopy(decided, games)}`
}

/** "Won 1", next to the games of the champion: they are not said again, but for the ones that are not in that count. */
export function wonCopy(wins: Count | undefined, games: number): string {
  if (wins === undefined) return ''
  const [won, decided] = wins
  return decided === 0 ? 'No valid results.' : `Won ${won}${undecidedCopy(decided, games)}.`
}

/** Three games and two results: without a word, one of the numbers looks wrong. */
export const undecidedCopy = (decided: number, games: number): string =>
  decided < games ? `, ${games - decided} without a valid result` : ''
