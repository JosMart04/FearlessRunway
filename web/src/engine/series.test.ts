import { describe, expect, it } from 'vitest'
import { lineups, play, remove } from './fixtures.ts'
import { runway, starterOf } from './runway.ts'
import { createSeries, nextSlot, nextTurn, place, playedBefore } from './series.ts'

const teams = lineups({ mid: 'ABCDEFG', bot: 'Z' }, { top: 'AXY' })
const mid = starterOf(teams, 'us', 'mid')
const top = starterOf(teams, 'them', 'top')

describe('Fearless', () => {
  const series = play([[1, 'us', 'pick', 'A', 'mid']])

  it('locks a played champion for both teams from the next game on', () => {
    expect(runway(series, 1, 'us', mid).left).toBe(6)
    expect(runway(series, 4, 'us', mid).left).toBe(6)
    expect(runway(series, 1, 'them', top).left).toBe(2)
  })

  it('makes it impossible to pick or ban it again, by either team', () => {
    for (const side of ['us', 'them'] as const) {
      for (const kind of ['pick', 'ban'] as const) {
        const slot = nextSlot(series.games[2]!, kind, side)!
        expect(place(series, 2, slot, { championId: 'A', role: 'mid' })).toEqual({
          ok: false,
          reason: 'played-earlier',
        })
      }
    }
  })

  it('restores it when the pick is removed', () => {
    const restored = remove(series, 1, 'A')
    expect(runway(restored, 1, 'us', mid).left).toBe(7)
    expect(runway(restored, 1, 'them', top).left).toBe(3)
    expect(playedBefore(restored, 4).size).toBe(0)
  })

  it('remembers the game where each champion was played', () => {
    const longer = play([[3, 'them', 'pick', 'X', 'top']], series)
    expect(runway(longer, 4, 'them', top).lights.map((light) => light.state)).toEqual([
      { kind: 'used', game: 0 },
      { kind: 'used', game: 2 },
      { kind: 'available' },
    ])
  })
})

describe('bans', () => {
  const series = play([
    [1, 'them', 'ban', 'A'],
    [1, 'them', 'ban', 'B'],
  ])

  it('only affect their own game', () => {
    expect(runway(series, 0, 'us', mid).left).toBe(5)
    expect(runway(series, 1, 'us', mid).left).toBe(7)
  })

  it('show as banned, not as used', () => {
    expect(runway(series, 0, 'us', mid).lights[0]!.state).toEqual({ kind: 'banned' })
  })
})

describe('placing', () => {
  it('starts empty, in both formats', () => {
    expect(createSeries('bo3').games).toHaveLength(3)
    expect(createSeries('bo5').games).toHaveLength(5)
    expect(nextTurn(createSeries().games[0]!)).toBe(0)
  })

  it('does not force the order: a pick can go in before the bans', () => {
    const series = play([[4, 'us', 'pick', 'A', 'mid']])
    expect(series.games[3]!.slots.filter(Boolean)).toHaveLength(1)
    expect(nextTurn(series.games[3]!)).toBe(0)
  })

  it('refuses a champion already in this draft', () => {
    const series = play([[1, 'us', 'ban', 'A']])
    const slot = nextSlot(series.games[0]!, 'pick', 'them')!
    expect(place(series, 0, slot, { championId: 'A', role: 'top' })).toEqual({
      ok: false,
      reason: 'already-in-draft',
    })
  })

  it('gives each role one pick per game and team', () => {
    const series = play([[1, 'us', 'pick', 'A', 'mid']])
    const slot = nextSlot(series.games[0]!, 'pick', 'us')!
    expect(place(series, 0, slot, { championId: 'B', role: 'mid' })).toEqual({
      ok: false,
      reason: 'role-taken',
    })
    expect(place(series, 0, slot, { championId: 'B', role: 'bot' }).ok).toBe(true)
  })

  it('can replace the pick of a turn', () => {
    const series = play([[1, 'us', 'pick', 'A', 'mid']])
    const slot = series.games[0]!.slots.findIndex(Boolean)
    const result = place(series, 0, slot, { championId: 'B', role: 'mid' })
    expect(result.ok && [...playedBefore(result.series, 1).keys()]).toEqual(['B'])
  })

  it('never changes the series it receives', () => {
    const series = createSeries()
    play([[1, 'us', 'pick', 'A', 'mid']], series)
    expect(series).toEqual(createSeries())
  })
})
