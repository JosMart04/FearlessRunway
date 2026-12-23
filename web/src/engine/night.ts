import type { Replay } from '../data/replay.ts'
import { lookAhead, type Ahead, type Reference } from './lookahead.ts'
import { lineupsOfReplay, recapOf } from './replay.ts'
import { teamRunways } from './runway.ts'
import { createSeries, GAMES } from './series.ts'
import { SIDES, type Side, type Starter } from './types.ts'

/**
 * What the rule of Look ahead would have said the night before a real series, next to what happened. It
 * knows only the games of earlier days. Nobody knew how many games there would be, so it speaks of every
 * one that the format allows.
 */
export interface NightPlayer {
  side: Side
  /** Position from top to support. */
  lane: number
  starter: Starter
  pool: number
  /** By game. Null in the first one, where nothing had been spent. */
  ahead: (Ahead | null)[]
  /** What was really left before each game that was played, without its bans: the rule does not count them. */
  left: number[]
}

/** The counts of the night before. Nothing was planned, so the role of each pick does not matter. */
export function referenceOfNight({ nightBefore: { minimumOpen, everybody, champions } }: Replay): Reference {
  const counts = new Map(champions.map(([id, picks, open]) => [id, [picks, open] as const]))
  return { minimumOpen, everybody, spentOf: (id) => ({ count: counts.get(id) ?? [0, 0], as: [] }) }
}

export function nightOf(replay: Replay): NightPlayer[] {
  const reference = referenceOfNight(replay)
  const lineups = lineupsOfReplay(replay)
  const series = createSeries(replay.format)
  const happened = recapOf(replay)
  return SIDES.flatMap((side) => {
    const views = series.games.map((_, game) => teamRunways(series, game, side, lineups))
    const { players } = happened.find((team) => team.side === side)!
    return lineups[side].starters.map((starter, lane): NightPlayer => ({
      side,
      lane,
      starter,
      pool: starter.lights.length,
      ahead: lookAhead(reference, series, views.map((view) => view[lane]!)),
      left: players[lane]!.picks.map(({ before }) => before),
    }))
  })
}

/** The same players if somebody had only taken one comfort pick away for each game: what the rule is next to. */
export const oneAGame = (players: readonly NightPlayer[]): NightPlayer[] =>
  players.map((player) => ({
    ...player,
    ahead: player.ahead.map(
      (one, game) => one && { method: 'one-a-game', left: Math.max(0, player.pool - game), chances: new Map() },
    ),
  }))

/** The same during the series: what had been said, and what was left in the games that have started. */
export const saidOf = ({ ahead, left }: NightPlayer, game: number): (Ahead | null)[] =>
  ahead.map((one, index) =>
    one && { method: 'said', left: one.left, chances: new Map(), ...(index <= game && { there: left[index] }) },
  )

export const gamesOf = ({ format }: Replay) => GAMES[format]

/** What was said of a player before a game, and what there was. Null in Game 1, or if it was not played. */
export function missOf({ ahead, left }: NightPlayer, game: number): { said: number; left: number; off: number } | null {
  const said = ahead[game]
  const there = left[game]
  return said && there !== undefined ? { said: said.left, left: there, off: said.left - there } : null
}

/** What was said of the ten players before a game, and what they had, all together. */
export function totalOf(players: readonly NightPlayer[], game: number): { said: number; left: number } {
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
  return {
    said: sum(players.map(({ ahead, pool }) => ahead[game]?.left ?? pool)),
    left: sum(players.map(({ left }) => left[game] ?? 0)),
  }
}

/** Mean distance between both, over the ten players and some games. Null before Game 2. */
export function errorOf(players: readonly NightPlayer[], games: readonly number[]): number | null {
  const misses = players.flatMap((player) => games.flatMap((game) => missOf(player, game) ?? []))
  return misses.length === 0 ? null : misses.reduce((sum, { off }) => sum + Math.abs(off), 0) / misses.length
}
