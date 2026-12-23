import type { Measured } from '../../data/planner.ts'
import type { Replay } from '../../data/replay.ts'
import { errorOf, gamesOf, missOf, oneAGame, totalOf, type NightPlayer } from '../../engine/night.ts'
import { date, plural, ROLE_NAMES } from '../../ui/format.ts'

/** What the night before says in words. It shows its misses, and never takes one series for a proof. */

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
const one = (value: number) => value.toFixed(1)

/** Before the series starts, for the game that is being looked at. */
export function eveCopy(replay: Replay, players: readonly NightPlayer[], game: number) {
  const { games, days } = replay.nightBefore
  const pools = sum(players.map(({ pool }) => pool))
  return {
    title:
      game === 0
        ? `The night before: ${pools} comfort picks to start with.`
        : `The night before: ${totalOf(players, game).said} of ${pools} comfort picks usually left by Game ${game + 1}.`,
    detail: `By the ${games} pro games until ${date(days[1])}, and nothing later. Press Play to see what really happened.`,
  }
}

/** During the series: what had been said of this game, all together. */
export function duringCopy(players: readonly NightPlayer[], game: number) {
  if (game === 0) {
    return {
      title: 'Game 1 spends the first ones.',
      detail: 'From Game 2 on, what the rule said the night before goes next to what was really left.',
    }
  }
  const { said, left } = totalOf(players, game)
  return {
    title: `Before Game ${game + 1} the rule said ${said} comfort picks left. There were ${left}.`,
    detail: `Off by ${one(errorOf(players, [game])!)} for each player on average. Bans of the game are not counted here.`,
  }
}

const played = (replay: Replay) => replay.games.map((_, game) => game)

/** One champion fewer for each game, in this series: what the rule goes next to, better or worse. */
export const oneAGameError = (players: readonly NightPlayer[], games: readonly number[]) =>
  one(errorOf(oneAGame(players), games)!)

/**
 * At the end: what was said of the last game and what there was. A total hides the misses that cancel out,
 * so the error of each player goes right after it, with the one of the test and the one of a subtraction.
 */
export function endCopy(replay: Replay, players: readonly NightPlayer[], measured: Measured | null) {
  const games = played(replay)
  const last = games.at(-1)!
  const { said, left } = totalOf(players, last)
  const test = measured
    ? `, and by ${one(measured.eve / 100)} in the test, ${measured.series} series of the ${measured.season}`
    : ''
  return {
    title: `The night before it said ${said}. ${left} ${left === 1 ? 'was' : 'were'} left.`,
    detail: `Comfort picks of the ten players before Game ${last + 1}. Off by ${one(errorOf(players, games)!)} for each on average${test}. Taking one away per game: by ${oneAGameError(players, games)}. One series proves nothing.`,
  }
}

/** "exact", "1 more than said" or "2 fewer than said". */
export const offCopy = (off: number): string =>
  off === 0 ? 'exact' : off < 0 ? `${-off} more` : `${off} fewer`

/** How many times it was exact, by one and by more, and the largest miss. */
export function missesCopy(replay: Replay, players: readonly NightPlayer[]): string {
  const misses = players.flatMap((player) =>
    played(replay).flatMap((game) => {
      const miss = missOf(player, game)
      return miss ? [{ ...miss, player, game }] : []
    }),
  )
  const by = (from: number, to = Infinity) => misses.filter(({ off }) => Math.abs(off) >= from && Math.abs(off) <= to).length
  const most = Math.max(...misses.map(({ off }) => Math.abs(off)))
  const worst = misses.filter(({ off }) => Math.abs(off) === most)
  const named = worst
    .slice(0, 3)
    .map(({ player: { starter }, game, said, left }) => `${ROLE_NAMES[starter.role]} ${starter.player} in Game ${game + 1}, ${said} said and ${left} left`)
  const more = worst.length > 3 ? `; and ${worst.length - 3} more` : ''
  const largest = most === 0 ? '' : ` The largest, by ${most}: ${named.join('; ')}${more}.`
  return `Of ${misses.length} numbers, ${by(0, 0)} were exact, ${by(1, 1)} were off by one and ${by(2)} by more.${largest}`
}

/** The games that the format allowed and nobody played. Empty when all were. */
export function notPlayedCopy(replay: Replay): string {
  const missing = gamesOf(replay) - replay.games.length
  if (missing === 0) return ''
  return `${plural(missing, 'game')} of the format ${missing === 1 ? 'was' : 'were'} not played, so there is nothing to compare there.`
}
