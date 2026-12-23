import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { idOf } from '../data/example.ts'
import { exampleReplays } from '../data/example-replay.ts'
import type { Replay, Replays } from '../data/replay.ts'
import { errorOf, gamesOf, missOf, nightOf, oneAGame, saidOf, totalOf } from './night.ts'
import { recapOf } from './replay.ts'

const [final, short] = exampleReplays.series as [Replay, Replay]
const mid = (replay: Replay) => nightOf(replay)[2]!

describe('the night before a series', () => {
  it('speaks of the ten players and of every game of the format, not only the ones that were played', () => {
    expect(final.games).toHaveLength(4)
    const players = nightOf(final)
    expect(players).toHaveLength(10)
    expect(gamesOf(final)).toBe(5)
    expect(players.every(({ ahead }) => ahead.length === 5 && ahead[0] === null)).toBe(true)
    expect(nightOf(short).every(({ ahead }) => ahead.length === 3)).toBe(true)
  })

  it('counts with its own reference, and nothing of what was played', () => {
    const { pool, ahead } = mid(final)
    expect(pool).toBe(5)
    const [first] = final.teams[0].starters[2]!.lights
    const [, picks, open] = final.nightBefore.champions.find(([id]) => id === first!.championId)!
    expect(ahead[1]!.chances.get(first!.championId)).toBeCloseTo(1 - picks / open)
    // Another ending changes what was left, and not what had been said.
    const other = { ...final, games: final.games.toReversed() }
    expect(mid(other).ahead).toEqual(ahead)
    const later = { ...final, day: '2031-01-01' }
    expect(mid(later).ahead).toEqual(ahead)
  })

  it('puts next to it what the recap already counts', () => {
    const [us] = recapOf(final)
    expect(mid(final).left).toEqual(us!.players[2]!.picks.map(({ before }) => before))
    expect(mid(final).left).toEqual([5, 3, 2, 1])
  })

  it('compares only the games that were played, from the second one', () => {
    const player = mid(final)
    expect(missOf(player, 0)).toBeNull()
    expect(missOf(player, 4)).toBeNull()
    const said = player.ahead[1]!.left
    expect(missOf(player, 1)).toEqual({ said, left: 3, off: said - 3 })
  })

  it('counts every miss, up or down', () => {
    const player = mid(final)
    const off = (values: number[]) => ({
      ...player,
      ahead: values.map((value, game) => (game === 0 ? null : { ...player.ahead[1]!, left: player.left[game]! + value })),
    })
    expect(errorOf([off([0, 2, -2, 0])], [0, 1, 2, 3])).toBeCloseTo(4 / 3)
    expect(errorOf([off([0, 0, 0, 0])], [1, 2, 3])).toBe(0)
    expect(errorOf([player], [0])).toBeNull()
  })

  it('goes next to one champion fewer for each game, and adds the ten players up', () => {
    const players = nightOf(final)
    const [less] = oneAGame([mid(final)])
    expect(less!.ahead.map((one) => one?.left)).toEqual([undefined, 4, 3, 2, 1])
    // 5, 3, 2 and 1 were left.
    expect(errorOf([less!], [1, 2, 3])).toBeCloseTo(1)
    const { said, left } = totalOf(players, 3)
    expect(said).toBe(players.reduce((sum, { ahead }) => sum + ahead[3]!.left, 0))
    expect(left).toBe(players.reduce((sum, player) => sum + player.left[3]!, 0))
  })

  it('shows what was left only of the games that have started', () => {
    const said = saidOf(mid(final), 1)
    expect(said[0]).toBeNull()
    expect(said[1]).toMatchObject({ method: 'said', there: 3 })
    expect(said[2]!.there).toBeUndefined()
    // It dims nothing: during the series the lights are the real ones.
    expect(said[1]!.chances.size).toBe(0)
  })
})

/** The published file, local only: git ignores it. */
const FILE = new URL('../../../derived/web/replay.json', import.meta.url)

describe.skipIf(!existsSync(FILE))('the real series', () => {
  const { series } = (existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf-8')) : { series: [] }) as Replays

  it.each(series.map((replay) => [replay.day, replay] as const))('%s knows nothing of its day', (day, replay) => {
    const [, last] = replay.nightBefore.days
    expect(last < day).toBe(true)
    const known = new Set(replay.nightBefore.champions.map(([id]) => id))
    const pools = replay.teams.flatMap(({ starters }) => starters.flatMap(({ lights }) => lights))
    expect(pools.every(({ championId }) => known.has(championId))).toBe(true)
  })

  it('were off by what the Python pipeline counts too', () => {
    const errors = series.map((replay) => {
      const all = replay.games.map((_, game) => game)
      const players = nightOf(replay)
      const { said, left } = totalOf(players, all.length - 1)
      const of = (some: typeof players) => Number(errorOf(some, all)!.toFixed(3))
      return [replay.day, of(players), of(oneAGame(players)), said, left]
    })
    expect(errors).toEqual(REAL_ERRORS)
  })
})

/**
 * The errors of the rule and of one a game are the ones of `tests/test_lookahead.py`, which counts them
 * from the database. Then, what was said of the last game and what was left.
 */
const REAL_ERRORS: [day: string, rule: number, oneAGame: number, said: number, left: number][] = [
  ['2026-05-24', 0.775, 1.6, 66, 60],
  ['2026-10-03', 0.833, 1.4, 69, 66],
  ['2026-06-06', 0.6, 1.467, 72, 70],
]

it('the invented champions of the example are in its own night', () => {
  expect(final.nightBefore.champions.some(([id]) => id === idOf('Orianna'))).toBe(true)
})
