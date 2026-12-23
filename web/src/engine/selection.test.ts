import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Count, Scout, SelectionRow } from '../data/scout.ts'
import {
  afterResult,
  countTally,
  edgeOf,
  firstPickChanged,
  leagueEdge,
  loserPickedFirst,
  sideChanges,
  teamSelection,
  wilson,
  winnerOnBlue,
} from './selection.ts'

/** Each game as blue, winner and first pick, between team 0 and team 1. The same as in Python. */
const series = (id: number, ...games: [blue: number, winner: number, first: number][]): SelectionRow[] =>
  games.map(([blue, winner, first], index) => [
    '2030-01-01', blue, blue === 0 ? 1 : 0, index + 1, winner === blue, first === blue, id,
  ])
const [A, B] = [0, 1]
const ROWS = [...series(0, [A, B, A], [B, B, A]), ...series(1, [A, A, A], [A, A, B], [A, B, B])]
const count = (tally: Parameters<typeof countTally>[0]) => countTally(tally)

describe('the league', () => {
  it('counts who had it and won, in the three ways', () => {
    const [side, order] = [leagueEdge(ROWS, 'side'), leagueEdge(ROWS, 'order')]
    expect([count(side.all), count(side.first), count(side.changed), side.changedSeries]).toEqual([[3, 5], [1, 2], [1, 2], 1])
    expect([count(order.all), count(order.first), count(order.changed), order.changedSeries]).toEqual([[2, 5], [1, 2], [2, 3], 1])
  })

  it('follows the winner of a game to the next one of the same series', () => {
    expect(count(winnerOnBlue(ROWS))).toEqual([3, 3])
    expect(sideChanges(ROWS)).toEqual({ lost: [1, 1], won: [0, 2] })
  })

  it.each<[Count, Count, Count, number]>([
    [[140, 200], [50, 70], [60, 100], 1],
    [[60, 200], [20, 70], [40, 100], -1],
    [[105, 200], [50, 70], [60, 100], 0],
    [[140, 200], [36, 70], [60, 100], 0],
    [[140, 200], [50, 70], [40, 100], 0],
    [[140, 200], [50, 70], [0, 0], 0],
  ])('has a clear edge only when the three agree: %j %j %j', (all, first, changed, expected) => {
    expect(edgeOf(all, first, changed)).toBe(expected)
  })
})

describe('what goes with the result of the game before', () => {
  it('counts one team by what happened before, next to the games it did not play', () => {
    // Team A: red after a win of B in game 1 of the first series; blue twice after winning in the other.
    expect(afterResult(ROWS, A, 'blue')).toEqual({
      first: { team: [2, 2], league: [0, 0] },
      won: { team: [2, 2], league: [0, 0] },
      lost: { team: [0, 1], league: [0, 0] },
    })
    expect(afterResult(ROWS, A, 'second')).toMatchObject({ first: { team: [0, 2] }, won: { team: [2, 2] }, lost: { team: [0, 1] } })
    const rows = [...ROWS, ...series(2, [A, A, A], [B, A, B]).map((row): SelectionRow => [row[0], row[1] + 2, row[2] + 2, row[3], row[4], row[5], 2])]
    expect(afterResult(rows, A, 'blue')).toMatchObject({
      first: { team: [2, 2], league: [1, 2] },
      won: { league: [0, 1] },
      lost: { league: [1, 1] },
    })
  })

  it('counts how often the first pick changed teams, and went to the one that had lost', () => {
    expect(count(firstPickChanged(ROWS))).toEqual([1, 3])
    expect(count(loserPickedFirst(ROWS))).toEqual([3, 3])
  })
})

describe('one team', () => {
  it('is compared with the games it did not play', () => {
    const rows = [...ROWS, ...series(2, [A, A, A]).map((row): SelectionRow => [row[0], 2, 3, 1, true, false, 2])]
    const { games, places } = teamSelection(rows, A)
    expect(games).toBe(5)
    expect([count(places.blue.won), count(places.red.won)]).toEqual([[2, 4], [0, 1]])
    expect([count(places['blue-first'].won), count(places['red-first'].won)]).toEqual([[1, 2], [0, 1]])
    expect([places.blue.league, places.red.league, places['blue-second'].league]).toEqual([[1, 1], [0, 1], [1, 1]])
  })
})

it('gives the same interval as Python', () => {
  const [low, high] = wilson([124, 212])
  expect([low.toFixed(4), high.toFixed(4)]).toEqual(['0.5176', '0.6491'])
  expect(wilson([0, 0])).toEqual([0, 1])
})

const REAL = new URL('../../../derived/web/scout.json', import.meta.url)
describe.skipIf(!existsSync(REAL))('with the match data', () => {
  const scout = existsSync(REAL) ? (JSON.parse(readFileSync(REAL, 'utf8')) as Scout) : null!

  it('gives the numbers that the developer approved', () => {
    const [side, order] = [leagueEdge(scout.selection, 'side'), leagueEdge(scout.selection, 'order')]
    expect([side.all, side.first, side.changed].map(count)).toEqual([[124, 212], [37, 75], [54, 127]])
    expect([order.all, order.first, order.changed].map(count)).toEqual([[101, 212], [38, 75], [81, 150]])
    expect([side.edge, order.edge, side.changedSeries, order.changedSeries]).toEqual([0, 0, 42, 49])
    expect(count(winnerOnBlue(scout.selection))).toEqual([120, 137])
    expect(sideChanges(scout.selection)).toEqual({ lost: [58, 71], won: [4, 66] })
    expect(count(firstPickChanged(scout.selection))).toEqual([71, 137])
    expect(count(loserPickedFirst(scout.selection))).toEqual([95, 137])
    const own = scout.opponents.findIndex(({ name }) => name === 'LYON')
    expect(afterResult(scout.selection, own, 'blue')).toEqual({
      first: { team: [14, 20], league: [55, 110] },
      won: { team: [27, 27], league: [80, 96] },
      lost: { team: [1, 14], league: [16, 96] },
    })
    expect(afterResult(scout.selection, own, 'second')).toEqual({
      first: { team: [14, 20], league: [55, 110] },
      won: { team: [19, 27], league: [67, 96] },
      lost: { team: [5, 14], league: [29, 96] },
    })
    const lyon = teamSelection(scout.selection, scout.opponents.findIndex(({ name }) => name === 'LYON'))
    const ids = ['blue', 'red', 'first', 'second', 'blue-first', 'blue-second', 'red-first', 'red-second'] as const
    expect(ids.map((id) => count(lyon.places[id].won))).toEqual([
      [27, 42], [15, 19], [17, 23], [25, 38], [8, 11], [19, 31], [9, 12], [6, 7],
    ])
    expect(lyon.edge).toEqual({ side: 0, order: 0 })
  })
})
