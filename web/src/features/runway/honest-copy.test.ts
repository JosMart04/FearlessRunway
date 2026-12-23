/** What the texts may say of a player with few games, with old ones or with none. */
import { describe, expect, it } from 'vitest'
import { examplePlanner } from '../../data/example.ts'
import type { Planner } from '../../data/planner.ts'
import { chanceAt } from '../../engine/curve.ts'
import { painOf } from '../../engine/decision.ts'
import { lineups, play, starter } from '../../engine/fixtures.ts'
import { headline } from '../../engine/headline.ts'
import { runway } from '../../engine/runway.ts'
import { createSeries } from '../../engine/series.ts'
import { squeezeOf } from '../../engine/squeeze.ts'
import type { Starter } from '../../engine/types.ts'
import { squeezeCurveCopy } from '../scout/copy.ts'
import {
  curveCopy,
  headlineCopy,
  laneCopy,
  lastGameCopy,
  optionsCopy,
  painCopy,
  recordNote,
  spentCopy,
} from './copy.ts'

const planner: Planner = {
  ...examplePlanner,
  coverage: { ...examplePlanner.coverage, days: ['2029-01-15', '2029-12-11'], missing: ['the North 2029', 'the West'] },
}
const { coverage } = planner
const chance = (options: number) => chanceAt(planner.curve, options)
const same = (id: string) => id
const frog = starter('top', '', { player: 'Frog', recordedGames: 0, recordedRole: null, windowGames: 0 })
const loki = starter('mid', 'ABCDEFG', { player: 'Loki', windowGames: 32 })
const blaber = starter('jungle', 'HIJKLMNOPQRSTUV', { player: 'Blaber', windowGames: 78 })
const say = (us: Parameters<typeof lineups>[0], series = createSeries()) => {
  const teams = lineups(us)
  return headlineCopy(headline(series, teams), teams, planner, chance)
}
const others = { bot: starter('bot', 'abcdefghi'), support: starter('support', 'jklmnopqr') }

describe('a player without games', () => {
  it('has none in this data, which says what it does not have', () => {
    expect(recordNote('no-games', frog, coverage)).toBe(
      'No games of Frog in this data. It does not cover the North 2029 or the West.',
    )
    expect(recordNote('no-games', { ...frog, lights: starter('top', 'A').lights.map((light) => ({ ...light, added: true })) }, coverage)).toBe(
      'No games of Frog in this data. It does not cover the North 2029 or the West. These comfort picks are your list.',
    )
  })

  it('is not the same as one with a few, and no champion twice', () => {
    const few = (windowGames: number) => starter('top', '', { player: 'Kita', recordedGames: windowGames, windowGames })
    const { title } = say({ top: few(4), jungle: blaber, mid: loki, ...others })
    expect(title).toBe('Top has 4 games, not enough. Mid is the shortest known runway.')
    expect(say({ top: few(1), jungle: blaber, mid: loki, ...others }).title).toMatch(/^Top has 1 game, not enough\./)
    const alert = play([...'ABC'].map((id, game) => [game + 1, 'us', 'pick', id, 'mid']))
    expect(say({ top: few(4), jungle: blaber, mid: loki, ...others }, alert).detail).toMatch(/^Top has 4 games, not enough\. Loki/)
  })

  it('is in the headline, which only compares the ones that are known', () => {
    const { title, detail } = say({ top: frog, jungle: blaber, mid: loki, ...others })
    expect(title).toBe('Top has no games in this data. Mid is the shortest known runway.')
    expect(detail).toBe('Few games make a pool look short: Loki has 7 comfort picks in 32, Blaber 15 in 78.')
  })

  it('compares whole pools, which the draft does not change', () => {
    const series = play([
      [1, 'us', 'pick', 'H', 'jungle'],
      [1, 'us', 'pick', 'A', 'mid'],
      [1, 'them', 'ban', 'I'],
      [1, 'them', 'ban', 'B'],
    ])
    const [before, after] = [createSeries(), series].map((one) => say({ top: frog, jungle: blaber, mid: loki, ...others }, one))
    expect(after).toEqual(before)
    // The same where only one player is named.
    const alone = { top: others.bot, mid: loki, ...others }
    expect(say(alone, play([[1, 'them', 'ban', 'B']])).detail).toBe(say(alone).detail)
  })

  it('counts a pool that the coach changed before the draft takes from it', () => {
    const lights = [...loki.lights, ...starter('mid', 'XY').lights.map((light) => ({ ...light, added: true as const }))]
    const pools = { top: frog, jungle: blaber, mid: { ...loki, lights }, ...others }
    expect(say(pools).detail).toMatch(/^Loki starts with 9 champions: 7 on record, and you added 2\./)
    expect(say(pools, play([[1, 'them', 'ban', 'A'], [1, 'them', 'ban', 'X']])).detail).toBe(say(pools).detail)
  })

  it('is in the detail when there is an alert, and with others they go together', () => {
    const series = play([...'ABC'].map((id, game) => [game + 1, 'us', 'pick', id, 'mid']))
    const alert = say({ top: frog, jungle: blaber, mid: loki, ...others }, series)
    expect(alert.title).toBe('Mid is running short in Game 4.')
    expect(alert.detail).toMatch(/^Top has no games in this data\. Loki has 4 comfort picks/)
    const impact = starter('support', '', { player: 'Impact', manualPool: true, recordedRole: 'top' })
    expect(say({ top: frog, jungle: blaber, mid: loki, bot: others.bot, support: impact }).title).toBe(
      'Top and Support are not known. Mid is the shortest known runway.',
    )
    expect(say({ top: others.bot, jungle: blaber, mid: loki, bot: others.bot, support: impact }).title).toBe(
      'Support is new in the role. Mid is the shortest known runway.',
    )
  })
})

it('the subtraction says what it is, and that it is not a forecast', () => {
  const games = (one: Starter, series = createSeries()) => series.games.map((_, game) => runway(series, game, 'us', one))
  expect(spentCopy(games(loki))).toBe(
    'If Loki spends one comfort pick in every game without a plan: 6 in Game 2, 5 in Game 3, 4 in Game 4, 3 in Game 5. It is arithmetic, not a forecast.',
  )
  expect(spentCopy(games(frog))).toBeNull()
})

describe('a sample', () => {
  it('goes next to the one with more games only when it is much smaller', () => {
    const inspired = starter('jungle', 'HIJKLMNOPQRS', { player: 'Inspired', windowGames: 40 })
    const { title, detail } = say({ top: others.bot, jungle: inspired, mid: loki, ...others })
    expect(title).toBe("Mid is Harbor's shortest runway.")
    expect(detail).toMatch(/^Loki has 7 comfort picks in 32 games\. League median for Mid/)
  })
})

describe('a player whose last game is far from the end of the data', () => {
  const naak: Starter = { ...loki, player: 'Naak', lastPlayed: '2029-07-31' }
  const view = (one: Starter) => runway(createSeries(), 0, 'us', one)

  it('says until when, on the runway and in its panel', () => {
    expect(laneCopy(view(naak), planner, same)).toEqual(['32 games, to Jul 31', 'league median 9'])
    expect(lastGameCopy(naak, coverage)).toBe(
      'The last game of Naak in this data is from Jul 31, 2029. The data goes on until Dec 11, 2029.',
    )
    const few = { ...naak, windowGames: 9, lights: naak.lights.slice(0, 2) }
    expect(laneCopy(view(few), planner, same)).toEqual(['Not enough games', '9 games, to Jul 31'])
  })

  it('says nothing when it is close', () => {
    const recent = { ...naak, lastPlayed: '2029-11-20' }
    expect(laneCopy(view(recent), planner, same)).toEqual(['from 32 games', 'league median 9'])
    expect(lastGameCopy(recent, coverage)).toBeNull()
    expect(lastGameCopy({ ...naak, lastPlayed: null }, coverage)).toBeNull()
  })

  it('says it too when there is none in the last year', () => {
    const clear = starter('top', '', { player: 'Clear', windowGames: 0, lastPlayed: '2028-09-17' })
    expect(recordNote('no-recent-games', clear, coverage)).toBe(
      'No games of Clear in the last 365 days. The last one in this data is from Sep 17, 2028.',
    )
  })
})

describe('with nothing left, there is no percentage: it is 0 by definition', () => {
  const series = play([...'ABCDEFG'].map((id, index) => [1 + Math.floor(index / 2), index % 2 ? 'them' : 'us', 'pick', id, index % 2 ? 'mid' : 'bot']))
  const view = runway(series, 4, 'us', loki)

  it('on the runway, in its panel and in the headline', () => {
    expect(view.options).toBe(0)
    expect(curveCopy(view, chance)).toBe('')
    expect(optionsCopy(view, 4, same)).toBe('Loki has no comfort pick left in Game 5.')
    const { title, detail } = say({ top: others.bot, jungle: blaber, mid: loki, support: others.support }, series)
    expect(title).toMatch(/^Mid /)
    expect(detail).not.toMatch(/\b0%|with 0|\b0 comfort/)
  })

  it('in the last one of a contested champion and of Squeeze', () => {
    const one = lineups({ mid: 'AB' }, { mid: 'AYZ' })
    const last = play([[1, 'us', 'pick', 'B', 'bot']])
    const pain = painCopy(painOf(last, one, 1, 'A', planner.curve), one, 'A')!
    expect(pain.lines[0]!.change).toBe('20% with 1 left (100 picks), and it is the last one')
    const [squeezed] = squeezeOf(last, lineups({}, { mid: 'AB' }), 1, planner.curve).runways
    expect(squeezeCurveCopy(squeezed!)).toBe('This is the last one: 20% with 1 left (100 picks).')
  })
})
