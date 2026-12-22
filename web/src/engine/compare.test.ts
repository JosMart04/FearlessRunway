import { describe, expect, it } from 'vitest'
import { brokenCopy, placedCopy, sourceCopy, unevenCopy } from '../features/runway/compare-copy.ts'
import { brokenOf, comparePlans, completenessOf } from './compare.ts'
import { lineups, play, starter } from './fixtures.ts'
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

describe('how complete both plans are', () => {
  const full = play([
    [1, 'us', 'pick', 'A', 'mid'],
    [1, 'us', 'ban', 'Q'],
    [2, 'us', 'pick', 'B', 'mid'],
  ])

  it('tells the one with fewer picks, which seems better only because it is emptier', () => {
    const emptier = play([[1, 'us', 'pick', 'A', 'mid']])
    // The fault this guards against: with less planned, the numbers can only be higher.
    const { runways } = comparePlans(views(full), views(emptier))
    expect(runways.flatMap(({ games }) => games).every(({ a, b }) => b >= a)).toBe(true)
    const seen = completenessOf(full, emptier)
    expect(seen).toEqual({
      placed: { a: { pick: 2, ban: 1 }, b: { pick: 1, ban: 0 } },
      uneven: { by: 'pick', fewer: 'b' },
    })
    expect(placedCopy(seen)).toBe('Plan A has 2 picks and 1 ban, Plan B 1 pick and no bans.')
    expect(unevenCopy(seen)).toEqual({
      title: 'Plan B has 1 pick fewer than Plan A.',
      detail:
        'It keeps more options only because it is less complete. Fill both to the same point before comparing them.',
    })
    expect(unevenCopy(completenessOf(emptier, full))!.title).toBe('Plan A has 1 pick fewer than Plan B.')
  })

  it('tells the bans apart, and the same number of picks in other games', () => {
    const bans = play([[1, 'us', 'pick', 'A', 'mid'], [2, 'us', 'pick', 'C', 'mid']])
    expect(completenessOf(full, bans).uneven).toEqual({ by: 'ban', fewer: 'b' })
    expect(unevenCopy(completenessOf(full, bans))!.title).toBe('Plan B has 1 ban fewer than Plan A.')
    const later = play([[1, 'us', 'ban', 'Q'], [4, 'us', 'pick', 'A', 'mid'], [5, 'us', 'pick', 'B', 'mid']])
    expect(completenessOf(full, later).uneven).toEqual({ by: 'games' })
    expect(unevenCopy(completenessOf(full, later))!.title).toBe('The two plans are not filled in the same games.')
  })

  it('has nothing to warn about when both are as complete', () => {
    const other = play([
      [1, 'us', 'pick', 'C', 'mid'],
      [1, 'us', 'ban', 'R'],
      [2, 'us', 'pick', 'D', 'mid'],
    ])
    expect(completenessOf(full, other).uneven).toBeNull()
    expect(unevenCopy(completenessOf(full, other))).toBeNull()
  })
})

describe('picks and bans that no longer hold', () => {
  // Written from the last game to the first one, as a coach who goes back to change an earlier game.
  const whole = play([[1, 'us', 'pick', 'A', 'mid'], [2, 'them', 'ban', 'Q']])
  const late = play([
    [3, 'us', 'pick', 'A', 'mid'],
    [2, 'them', 'ban', 'A'],
    [1, 'us', 'pick', 'A', 'mid'],
  ])

  it('are named with their plan, their game and the game where they were played', () => {
    const broken = brokenOf(whole, late)
    expect(broken).toEqual([
      { plan: 'b', kind: 'ban', game: 1, championId: 'A', playedIn: 0 },
      { plan: 'b', kind: 'pick', game: 2, championId: 'A', playedIn: 0 },
    ])
    expect(broken.map((one) => brokenCopy(one, (id) => `Champion ${id}`))).toEqual([
      'Plan B, Game 2: the ban of Champion A no longer holds. Played in Game 1.',
      'Plan B, Game 3: the pick of Champion A no longer holds. Played in Game 1.',
    ])
  })

  it('are told apart when both plans have them, and never as a reason to choose one', () => {
    expect(brokenOf(late, late).map(({ plan }) => plan)).toEqual(['a', 'a', 'b', 'b'])
    const said = brokenOf(late, late).map((one) => brokenCopy(one, (id) => id)).join(' ')
    expect(said).not.toMatch(/better|worse|best|should/i)
  })

  it('are none in two plans that can be played', () => {
    expect(brokenOf(whole, whole)).toEqual([])
  })
})

it('never gives the games of another role as the source of a list', () => {
  const listed = [{ championId: 'A', games: null, lastPlayed: null, added: true as const }]
  expect(sourceCopy(starter('mid', 'AB'))).toBe('from 40 games')
  expect(sourceCopy(starter('support', '', { manualPool: true, lights: listed }))).toBe('from your list')
  expect(sourceCopy(starter('top', '', { recordedGames: 0, windowGames: 0, lights: listed }))).toBe('from your list')
  expect(sourceCopy(starter('support', '', { manualPool: true }))).toBe('no list yet')
})
