import { describe, expect, it } from 'vitest'
import { applyNotes, type Note } from './crew.ts'
import { conflicts } from './editing.ts'
import { exampleSeries } from './example.ts'
import { lineups, starter } from './fixtures.ts'
import { headline } from './headline.ts'
import { pickSlot, createSeries } from './series.ts'
import type { RecordLight, Starter } from './types.ts'

// Later letters have more games, so the rule starts from the end of each pool.
const teams = lineups({ mid: 'ABCDEFG', jungle: 'abcdefgh' }, { mid: 'GFEDCBAZYXWV', bot: '12345678' })

const championOf = (series: ReturnType<typeof exampleSeries>, game: number, role: 'mid' | 'top') => {
  const slot = pickSlot(series.games[game]!, 'us', role)
  return slot === null ? null : series.games[game]!.slots[slot]!.championId
}

describe('example series', () => {
  const series = exampleSeries(teams)

  it('gives each player their most played comfort champion still free', () => {
    expect(championOf(series, 0, 'mid')).toBe('G')
  })

  it('leaves empty the turn of a player without comfort champions', () => {
    expect(championOf(series, 0, 'top')).toBeNull()
  })

  it('never breaks Fearless, and gives the same result every time', () => {
    expect(conflicts(series)).toEqual([])
    expect(exampleSeries(teams)).toEqual(series)
  })

  it('is the same with champions to practice: putting one in would say that the player will play it', () => {
    const practiced = (one: Starter, ...ids: string[]): Starter =>
      applyNotes(one as Starter<RecordLight>, ids.map((championId): Note => ({ championId, change: 'practice', marked: false })))
    const [top, , mid] = teams.us.starters
    const us = lineups({ mid: practiced(mid!, 'X', 'Y'), jungle: 'abcdefgh', top: practiced(top!, 'P') })
    expect(exampleSeries({ ...teams, us: us.us })).toEqual(series)
  })

  it('adapts to three games', () => {
    expect(exampleSeries(teams, 'bo3').games).toHaveLength(3)
  })
})

describe('headline', () => {
  it('points at our shortest known runway before anything is played', () => {
    expect(headline(createSeries(), teams)).toMatchObject({
      kind: 'shortest',
      runway: { starter: { role: 'mid' }, options: 7 },
    })
  })

  it('reports the first game where a runway turns red', () => {
    const short = lineups({ mid: 'ABCDE' }, { mid: 'ABCDE' })
    const result = headline(exampleSeries(short), short)
    // Game 1 takes two of the five. In game 2 they pick first and take a third before we choose.
    expect(result).toMatchObject({ kind: 'critical', game: 1, runway: { side: 'us', options: 2 } })
  })

  it('does not call an alert on players without enough games', () => {
    const rookies = lineups({ mid: starter('mid', 'A', { windowGames: 5 }) })
    expect(headline(createSeries(), rookies).kind).toBe('no-data')
  })
})
