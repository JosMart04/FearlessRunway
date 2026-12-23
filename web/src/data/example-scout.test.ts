/** The invented report says which rule it follows, so its numbers have to pass it. */
import { describe, expect, it } from 'vitest'
import { countOf, halvesOf, rateOf } from '../engine/scout.ts'
import { afterResult, wilson, type Assigned } from '../engine/selection.ts'
import { exampleScout } from './example-scout.ts'
import type { Count, Tendency } from './scout.ts'

const { rule, teams, selection, opponents } = exampleScout
const seasons = teams.filter(({ games }) => games.length >= rule.games)
const cases = seasons.flatMap((team) =>
  [...team.tendencies, ...team.bans, ...team.changes].map(
    (one): [string, Tendency, number] => [`${team.name}, ${one.kind} ${one.subject}`, one, team.firstHalf],
  ),
)
const points = (from: Count, to: Count) => Math.round(1000 * (rateOf(to) - rateOf(from))) / 10

describe('every pattern of the invented report', () => {
  it.each(cases)('%s is seen often enough, and over the league', (_, one) => {
    const count = countOf(one)
    expect(count[1]).toBeGreaterThanOrEqual(rule.games)
    expect(count[0]).toBeGreaterThanOrEqual(rule.times)
    expect(points(one.league, count)).toBeGreaterThanOrEqual(rule.points)
  })

  it.each(cases)('%s has the interval, the halves and the label of its games', (_, one, firstHalf) => {
    const [first, second] = halvesOf(one, firstHalf)
    const [before, after] = one.leagueHalves
    expect(one.interval).toEqual(wilson(countOf(one)).map((end) => Math.round(100 * end)))
    expect([before[0] + after[0], before[1] + after[1]]).toEqual(one.league)
    const enough = Math.min(first[1], second[1]) >= rule.changeGames
    const moved = points(first, second)
    expect(one.change).toBe(!enough || Math.abs(moved) < rule.changePoints ? null : moved > 0 ? 'up' : 'down')
    const inBoth = rateOf(first) > rateOf(before) && rateOf(second) > rateOf(after)
    const isStrong = wilson(countOf(one))[0] > rateOf(one.league)
    expect(one.strength).toBe(!inBoth ? null : isStrong ? 'strong' : 'lean')
  })

  it('counts the ones that it shows', () => {
    for (const { tendencies, changes, changesCompared, strong, lean } of seasons) {
      const passed = (label: string) => tendencies.filter(({ strength }) => strength === label).length
      expect([strong.passed, lean.passed]).toEqual([passed('strong'), passed('lean')])
      expect(changes.every(({ change }) => change !== null)).toBe(true)
      expect(changesCompared).toBeGreaterThanOrEqual(changes.length)
      expect(changesCompared).toBeLessThanOrEqual(exampleScout.patterns)
    }
  })

  it('has the same side and draft order as its list of games', () => {
    for (const { name, tendencies } of seasons) {
      const team = opponents.findIndex((one) => one.name === name)
      for (const one of tendencies.filter(({ kind }) => kind === 'side' || kind === 'order')) {
        const { first, won, lost } = afterResult(selection, team, one.subject as Assigned)
        const total = [first, won, lost].reduce<Count>(([a, b], { team: [c, d] }) => [a + c, b + d], [0, 0])
        expect(total, one.kind).toEqual(countOf(one))
      }
    }
  })
})
