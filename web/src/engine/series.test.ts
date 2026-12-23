import { describe, expect, it } from 'vitest'
import { lineups, play, remove } from './fixtures.ts'
import { runway, starterOf } from './runway.ts'
import { turnSide } from './draft.ts'
import { createSeries, nextSlot, nextTurn, place, playedBefore, type GameDraft } from './series.ts'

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
    // And the draft goes on from there: it does not go back to the bans that were left empty.
    expect(nextTurn(series.games[3]!)).toBe(8)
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

describe('the turn that waits', () => {
  /** A draft of Game 1, where we pick first, with these turns filled. They count from 1. */
  const filled = (...turns: number[]): GameDraft => {
    const [draft] = createSeries().games
    return {
      ...draft!,
      slots: draft!.slots.map((_, slot) =>
        turns.includes(slot + 1) ? { championId: `c${slot}`, role: null } : null,
      ),
    }
  }
  const next = (draft: GameDraft, skipBans = false) => {
    const slot = nextTurn(draft, { skipBans })
    return slot === null ? null : slot + 1
  }
  const from = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, i) => first + i)

  it('is the first empty one after the last one filled', () => {
    expect(next(filled())).toBe(1)
    expect(next(filled(1, 2))).toBe(3)
    expect(next(filled(7))).toBe(8)
    // Turn 2 was left empty: the draft goes on, and does not guess why.
    expect(next(filled(1, 3))).toBe(4)
    // After the first round of picks come bans, also for a coach who has planned none.
    expect(next(filled(...from(7, 12)))).toBe(13)
  })

  it('goes back to the first gap only when nothing is empty after it', () => {
    expect(next(filled(...from(7, 20)))).toBe(1)
    expect(next(filled(...from(1, 8), ...from(10, 20)))).toBe(9)
    expect(next(filled(...from(1, 20)))).toBeNull()
  })

  it('only goes through the picks when bans are skipped, whatever bans there are', () => {
    expect(next(filled(), true)).toBe(7)
    expect(next(filled(7), true)).toBe(8)
    expect(next(filled(...from(7, 12)), true)).toBe(17)
    // A ban of the second round does not make it jump over the picks before it.
    expect(next(filled(1, 7, 14), true)).toBe(8)
    expect(next(filled(...from(8, 12), ...from(17, 20)), true)).toBe(7)
    expect(next(filled(...from(7, 12), ...from(17, 20)), true)).toBeNull()
  })

  it('is the same rule inside the picks of one team', () => {
    const slot = (draft: GameDraft, side: 'us' | 'them') => nextSlot(draft, 'pick', side)! + 1
    expect(slot(filled(), 'them')).toBe(8)
    expect(slot(filled(8, 9), 'us')).toBe(7)
    expect(slot(filled(10), 'us')).toBe(11)
    expect(slot(filled(10, 11, 18, 19), 'us')).toBe(7)
    expect(turnSide(slot(filled(7), 'us') - 1, 'us')).toBe('us')
  })
})
