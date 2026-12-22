import { expect, it } from 'vitest'
import { comparePlans } from './compare.ts'
import { lineups, play } from './fixtures.ts'
import { teamRunways } from './runway.ts'
import type { Series } from './series.ts'

const teams = lineups({ mid: 'ABCDEF', bot: 'XYZ' }, { mid: 'AQR' })
const views = (series: Series) =>
  series.games.map((_, game) => ({
    us: teamRunways(series, game, 'us', teams),
    them: teamRunways(series, game, 'them', teams),
  }))

it('finds what changes from one plan to the other, in both teams and every later game', () => {
  const first = views(play([[1, 'us', 'pick', 'A', 'mid']]))
  const second = views(play([[1, 'us', 'pick', 'B', 'mid']]))
  const { runways, different, total, alerts } = comparePlans(first, second)
  expect(total).toBe(50)
  // Our mid loses one either way. The rival only loses A, from Game 1 on.
  const rival = runways.find(({ side, starter }) => side === 'them' && starter.role === 'mid')!
  expect(rival.games.map(({ a, b }) => [a, b])).toEqual(Array(5).fill([2, 3]))
  expect(different).toBe(5)
  const mid = runways.find(({ side, starter }) => side === 'us' && starter.role === 'mid')!
  expect(mid.games.map(({ a, b, different }) => [a, b, different])).toEqual([
    [6, 6, false],
    ...Array(4).fill([5, 5, false]),
  ])
  // Our bot has three all along, and the rival mid falls to two only in the first plan.
  expect(alerts).toEqual({ a: { low: 5, critical: 5 }, b: { low: 10, critical: 0 } })
})

it('finds nothing between a plan and its copy', () => {
  const same = views(play([[2, 'them', 'pick', 'A', 'mid']]))
  expect(comparePlans(same, same).different).toBe(0)
})
