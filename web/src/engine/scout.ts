import type { Count, Counted, GameRow, TeamReport } from '../data/scout.ts'
import { ROLES } from './types.ts'

/** The rates of the report. All of them come from counting lists of games, never from the file. */

export const countOf = ({ seen, rest }: Counted): Count => [seen.length, seen.length + rest.length]

export const rateOf = ([times, total]: Count): number => (total === 0 ? 0 : times / total)

/** Every game that counts, oldest first, in the two halves of the season. */
export function seasonOf(entry: Counted, firstHalf: number): [boolean[], boolean[]] {
  const games = [
    ...entry.seen.map((index) => ({ index, seen: true })),
    ...entry.rest.map((index) => ({ index, seen: false })),
  ].toSorted((a, b) => a.index - b.index)
  const half = (first: boolean) =>
    games.filter(({ index }) => index < firstHalf === first).map(({ seen }) => seen)
  return [half(true), half(false)]
}

export function halvesOf(entry: Counted, firstHalf: number): [Count, Count] {
  const [first, second] = seasonOf(entry, firstHalf)
  const count = (games: boolean[]): Count => [games.filter(Boolean).length, games.length]
  return [count(first), count(second)]
}

export interface Spread {
  series: number
  opponents: number
  /** Against our team: how many times, out of how many games. */
  us: Count
}

/** Where a pattern happened. A habit against one opponent is not a habit against everybody. */
export function spreadOf(entry: Counted, games: GameRow[], us: (opponent: number) => boolean): Spread {
  const seen = entry.seen.map((index) => games[index]!)
  const against = (indexes: number[]) => indexes.filter((index) => us(games[index]![1])).length
  return {
    series: new Set(seen.map((game) => game[4])).size,
    opponents: new Set(seen.map((game) => game[1])).size,
    us: [against(entry.seen), against(entry.seen) + against(entry.rest)],
  }
}

/** Two of three: from there on, the line itself says that it was mostly one opponent. */
const MOSTLY = 2 / 3

/** The opponent behind most of the times a pattern happened, or null when they are spread. */
export function mainOpponent(
  { seen }: Pick<Counted, 'seen'>,
  games: GameRow[],
): { opponent: number; times: number } | null {
  const times = new Map<number, number>()
  for (const index of seen) {
    const opponent = games[index]![1]
    times.set(opponent, (times.get(opponent) ?? 0) + 1)
  }
  const [most] = [...times].toSorted((a, b) => b[1] - a[1])
  return most && most[1] >= MOSTLY * seen.length ? { opponent: most[0], times: most[1] } : null
}

export interface Stage {
  /** Positions of its games in the report. */
  games: number[]
  series: number
  comfort: Count
  /** The same count with only the series that reached Game 3. */
  reached: Count
  /** Games per role, in the order of the roles. */
  firstPick: number[]
  lastPick: number[]
}

const LAST_STAGE = 3

/** Game 1, Game 2, and Games 3 to 5 together. */
export function stagesOf({ games }: TeamReport): Stage[] {
  const long = new Set(games.filter((game) => game[2] === LAST_STAGE).map((game) => game[4]))
  const comfortOf = (rows: GameRow[]): Count => [
    rows.reduce((sum, game) => sum + game[5], 0),
    rows.reduce((sum, game) => sum + game[6], 0),
  ]
  return [1, 2, LAST_STAGE].map((stage) => {
    const indexes = games.flatMap((game, index) =>
      Math.min(game[2], LAST_STAGE) === stage ? [index] : [],
    )
    const rows = indexes.map((index) => games[index]!)
    return {
      games: indexes,
      series: new Set(rows.map((game) => game[4])).size,
      comfort: comfortOf(rows),
      reached: comfortOf(rows.filter((game) => long.has(game[4]))),
      firstPick: ROLES.map((role) => rows.filter((game) => game[7] === role).length),
      lastPick: ROLES.map((role) => rows.filter((game) => game[8] === role).length),
    }
  })
}

/** How many Games 1, 2, 3, 4 and 5 a team played. */
export const gamesByNumber = ({ games }: TeamReport): number[] =>
  [1, 2, 3, 4, 5].map((number) => games.filter((game) => game[2] === number).length)

export const seriesOf = ({ games }: TeamReport): number => new Set(games.map((game) => game[4])).size
