import { describe, expect, it } from 'vitest'
import type { CurveRange } from './curve.ts'
import { lineups, play, starter } from './fixtures.ts'
import { createSeries } from './series.ts'
import { costGroups, squeezeOf } from './squeeze.ts'

/** Invented curve: 10 points per light up to 5, flat from there. */
const curve: CurveRange[] = [
  ...[0, 1, 2, 3, 4].map((n) => ({ from: n, to: n, picks: 100, comfort: n * 10 })),
  { from: 5, to: null, picks: 200, comfort: 100 },
]
const teams = lineups(
  { mid: 'ABC', jungle: 'BJ', top: starter('top', 'X', { windowGames: 5 }) },
  { mid: 'ADBC', top: 'DE', support: starter('support', 'Q', { windowGames: 5 }) },
)
const roles = (list: { starter: { role: string } }[]) => list.map((view) => view.starter.role)

describe('where each rival runway loses an option', () => {
  const report = squeezeOf(createSeries(), teams, 0, curve)

  it('goes from the shortest runway to the longest, with the change on the curve', () => {
    expect(report.runways.map(({ runway }) => [runway.starter.role, runway.left])).toEqual([
      ['top', 2],
      ['mid', 4],
    ])
    expect(report.runways[1]).toMatchObject({
      now: { rate: 0.4, picks: 100 },
      without: { rate: 0.3, picks: 100 },
    })
  })

  it('puts first what costs us least, and keeps the recent ones first between equals', () => {
    expect(report.runways[1]!.squeezes).toEqual([
      { championId: 'D', takes: ['top', 'mid'], costs: [] },
      { championId: 'A', takes: ['mid'], costs: ['mid'] },
      { championId: 'C', takes: ['mid'], costs: ['mid'] },
      { championId: 'B', takes: ['mid'], costs: ['jungle', 'mid'] },
    ])
    expect(costGroups(report.runways[1]!.squeezes).map(({ costs, squeezes }) => [costs, squeezes.length])).toEqual([
      [[], 1],
      [['mid'], 2],
      [['jungle', 'mid'], 1],
    ])
  })

  it('sets apart the runways without enough games, and says whose cost is not known', () => {
    expect(roles(report.unknown)).toEqual(['jungle', 'bot', 'support'])
    expect(roles(report.costUnknown)).toEqual(['top', 'bot', 'support'])
  })
})

describe('the series as it is now', () => {
  const series = play([
    [1, 'us', 'pick', 'D', 'top'],
    [1, 'them', 'ban', 'A'],
    [1, 'them', 'pick', 'E', 'top'],
  ])

  it('leaves out what is gone in that game, and who has already picked', () => {
    const first = squeezeOf(series, teams, 0, curve)
    expect(roles(first.decided)).toEqual(['top'])
    expect(first.runways[0]!.squeezes.map(({ championId }) => championId)).toEqual(['C', 'B'])
  })

  it('brings the banned ones back in the next game, but not the played ones', () => {
    const second = squeezeOf(series, teams, 1, curve)
    expect(second.runways[0]!.runway.left).toBe(0)
    expect(second.runways[0]).toMatchObject({ without: null, squeezes: [] })
    expect(second.runways[1]!.squeezes.map(({ championId }) => championId)).toEqual(['A', 'C', 'B'])
  })
})
