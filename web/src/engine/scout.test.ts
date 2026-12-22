import { describe, expect, it } from 'vitest'
import type { GameRow, TeamReport } from '../data/scout.ts'
import { countOf, gamesByNumber, halvesOf, mainOpponent, rateOf, seasonOf, seriesOf, spreadOf, stagesOf } from './scout.ts'

/** Opponent, game number, series, comfort picks of five. */
const game = (opponent: number, number: number, series: number, comfort: number): GameRow => [
  '2030-01-01', opponent, number, true, series, comfort, 5, 'mid', number === 1 ? 'top' : null,
]

/** Two short series and one that reached Game 4. */
const games = [
  game(0, 1, 0, 5), game(0, 2, 0, 4),
  game(1, 1, 1, 4), game(1, 2, 1, 3), game(1, 3, 1, 3), game(1, 4, 1, 1),
  game(0, 1, 2, 3), game(0, 2, 2, 3),
]
const entry = { seen: [0, 4, 7], rest: [6, 2, 5], league: [1, 2] as [number, number] }

describe('a rate', () => {
  it('is the number of games in its list', () => {
    expect(countOf(entry)).toEqual([3, 6])
    expect(rateOf(countOf(entry))).toBe(0.5)
    expect(rateOf([0, 0])).toBe(0)
  })

  it('keeps the order of the season and its two halves', () => {
    expect(seasonOf(entry, 4)).toEqual([[true, false], [true, false, false, true]])
    expect(halvesOf(entry, 4)).toEqual([[1, 2], [2, 4]])
  })

  it('says where it happened, and how much of it was against us', () => {
    expect(spreadOf(entry, games, (opponent) => opponent === 0)).toEqual({
      series: 3,
      opponents: 2,
      us: [2, 3],
    })
    expect(spreadOf(entry, games, () => false).us).toEqual([0, 0])
  })
})

describe('mostly one opponent', () => {
  // Opponents by position: 0 0 1 1 1 1 0 0.
  it.each([
    ['all of them', [2, 3, 4], { opponent: 1, times: 3 }],
    ['exactly two of three', [2, 3, 0], { opponent: 1, times: 2 }],
    ['less than two of three', [2, 3, 4, 0, 1], null],
    ['nothing', [], null],
  ])('%s', (_, seen, expected) => expect(mainOpponent({ seen }, games)).toEqual(expected))
})

describe('the stages of a series', () => {
  const team = { games } as TeamReport
  const [first, second, last] = stagesOf(team)

  it('puts Games 3 to 5 together and counts each one apart', () => {
    expect([first!.games, second!.games, last!.games]).toEqual([[0, 2, 6], [1, 3, 7], [4, 5]])
    expect(gamesByNumber(team)).toEqual([3, 3, 1, 1, 0])
    expect(seriesOf(team)).toBe(3)
    expect(last!.series).toBe(1)
  })

  it('repeats the count with only the series that reached Game 3', () => {
    expect([first!.comfort, second!.comfort, last!.comfort]).toEqual([[12, 15], [10, 15], [4, 10]])
    expect([first!.reached, second!.reached, last!.reached]).toEqual([[4, 5], [3, 5], [4, 10]])
  })

  it('leaves out of the roles the games without a record', () => {
    expect(first!.lastPick).toEqual([3, 0, 0, 0, 0])
    expect(second!.lastPick).toEqual([0, 0, 0, 0, 0])
    expect(second!.firstPick).toEqual([0, 0, 3, 0, 0])
  })
})
