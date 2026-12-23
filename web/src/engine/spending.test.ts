import { describe, expect, it } from 'vitest'
import { lineups, play, starter } from './fixtures.ts'
import { headline } from './headline.ts'
import { runway, teamRunways } from './runway.ts'
import { createSeries, type Series } from './series.ts'
import { ifSpent } from './spending.ts'

const loki = starter('mid', 'ABCDEFG', { player: 'Loki' })
const teams = lineups({ mid: loki }, { mid: 'AZYXWV' })
const games = (series: Series) => series.games.map((_, game) => runway(series, game, 'us', loki))
const options = (series: Series) => games(series).map((view) => view.options)

describe('what would be left with one comfort pick spent in each game', () => {
  it('goes down by one for every game before without a pick of the role', () => {
    expect(options(createSeries())).toEqual([7, 7, 7, 7, 7])
    expect(ifSpent(games(createSeries()))).toEqual([null, 6, 5, 4, 3])
  })

  it('takes away nothing twice: a planned pick is already out of the real number', () => {
    const series = play([
      [1, 'us', 'pick', 'A', 'mid'],
      [3, 'us', 'pick', 'B', 'mid'],
    ])
    expect(options(series)).toEqual([7, 6, 6, 5, 5])
    // Game 2 is the first one open, and Game 3 has its pick: only Games 4 and 5 have something to say.
    expect(ifSpent(games(series))).toEqual([null, null, null, 4, 3])
  })

  it('counts the bans of a game, and never goes under zero', () => {
    const banned = play([[2, 'them', 'ban', 'C']])
    expect(ifSpent(games(banned))).toEqual([null, 5, 5, 4, 3])
    const short = starter('mid', 'AB')
    expect(ifSpent(createSeries().games.map((_, game) => runway(createSeries(), game, 'us', short)))).toEqual([
      null, 1, 0, 0, 0,
    ])
  })

  it('says nothing of a runway without anything to count, nor of a series with every pick planned', () => {
    const frog = starter('top', '', { recordedGames: 0, windowGames: 0 })
    expect(ifSpent(createSeries().games.map((_, game) => runway(createSeries(), game, 'us', frog)))).toEqual(
      [null, null, null, null, null],
    )
    const full = play([...'ABCDE'].map((id, game) => [game + 1, 'us', 'pick', id, 'mid']))
    expect(ifSpent(games(full))).toEqual([null, null, null, null, null])
  })

  it('is arithmetic apart: the numbers, the alerts and the headline do not know of it', () => {
    const series = createSeries()
    const before = structuredClone(teamRunways(series, 4, 'us', teams))
    const said = headline(series, teams)
    expect(ifSpent(games(series)).at(-1)).toBe(3)
    expect(teamRunways(series, 4, 'us', teams)).toEqual(before)
    // Three left would be an alert. It is not one.
    expect(before.find((view) => view.starter.role === 'mid')).toMatchObject({ options: 7, level: 'clear' })
    expect(said.kind).toBe('shortest')
  })
})
