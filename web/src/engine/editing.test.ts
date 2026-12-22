import { describe, expect, it } from 'vitest'
import { slotsOf } from './draft.ts'
import {
  conflicts,
  countPlaced,
  resetGame,
  resetSeries,
  setFirstPick,
  setFormat,
} from './editing.ts'
import { lineups, play, remove } from './fixtures.ts'
import { runway, starterOf } from './runway.ts'
import { createSeries } from './series.ts'

const mid = starterOf(lineups({ mid: 'ABCDEFG' }), 'us', 'mid')

describe('editing an earlier game', () => {
  const planned = play([
    [2, 'us', 'pick', 'B', 'mid'],
    [3, 'them', 'ban', 'C'],
    [4, 'us', 'pick', 'D', 'mid'],
  ])

  it('recalculates the games after it', () => {
    const edited = play([[1, 'them', 'pick', 'A', 'mid']], planned)
    const options = (series: typeof planned) =>
      series.games.map((_, game) => runway(series, game, 'us', mid).options)
    // Game 3 is lower than its neighbours because C is banned only there.
    expect(options(planned)).toEqual([7, 7, 5, 6, 5])
    expect(options(edited)).toEqual([6, 6, 4, 5, 4])
    expect(conflicts(edited)).toEqual([])
  })

  it('marks a later pick or ban that no longer holds, without deleting it', () => {
    const edited = play(
      [
        [1, 'them', 'pick', 'B', 'mid'],
        [1, 'us', 'pick', 'C', 'bot'],
      ],
      planned,
    )
    expect(conflicts(edited)).toMatchObject([
      { game: 1, championId: 'B', playedIn: 0 },
      { game: 2, championId: 'C', playedIn: 0 },
    ])
    expect(edited.games[1]).toEqual(planned.games[1])
  })

  it('clears the mark when the earlier pick is taken back', () => {
    const edited = play([[1, 'them', 'pick', 'B', 'mid']], planned)
    expect(conflicts(remove(edited, 1, 'B'))).toEqual([])
  })
})

describe('changing who picks first', () => {
  it('keeps every pick and ban with its team, in the same order', () => {
    const series = play([
      [1, 'us', 'ban', 'X'],
      [1, 'us', 'pick', 'A', 'mid'],
      [1, 'them', 'pick', 'B', 'mid'],
      [1, 'them', 'pick', 'C', 'top'],
    ])
    const flipped = setFirstPick(series, 0, 'them')
    const placed = (kind: 'pick' | 'ban', side: 'us' | 'them') =>
      slotsOf(kind, side, 'them').map((slot) => flipped.games[0]!.slots[slot]?.championId)
    expect(placed('ban', 'us')[0]).toBe('X')
    expect(placed('pick', 'us')[0]).toBe('A')
    expect(placed('pick', 'them').slice(0, 2)).toEqual(['B', 'C'])
    expect(setFirstPick(flipped, 0, 'us').games[0]!.slots).toEqual(series.games[0]!.slots)
  })

  it('is an assumption until the coach sets it, game by game', () => {
    const assumed = (series: ReturnType<typeof createSeries>) =>
      series.games.map((game) => game.firstPickAssumed)
    const start = createSeries('bo3')
    expect(start.games.map((game) => game.firstPick)).toEqual(['us', 'them', 'us'])
    expect(assumed(start)).toEqual([true, true, true])
    expect(assumed(setFirstPick(start, 1, 'us'))).toEqual([true, false, true])
    // Confirming the value on screen also counts.
    const confirmed = setFirstPick(start, 0, 'us')
    expect(assumed(confirmed)).toEqual([false, true, true])
    expect(setFirstPick(confirmed, 0, 'us')).toBe(confirmed)
  })

  it('changes the options a role had, because the turns moved', () => {
    const series = play([
      [1, 'us', 'pick', 'A', 'mid'],
      [1, 'them', 'pick', 'B', 'mid'],
    ])
    expect(runway(series, 0, 'us', mid).options).toBe(7)
    expect(runway(setFirstPick(series, 0, 'them'), 0, 'us', mid).options).toBe(6)
  })
})

describe('format and resets', () => {
  const series = play([
    [1, 'us', 'pick', 'A', 'mid'],
    [5, 'us', 'pick', 'B', 'mid'],
  ])

  it('goes from five games to three and back', () => {
    const short = setFormat(series, 'bo3')
    expect(short.games).toHaveLength(3)
    expect(short.games[0]).toEqual(series.games[0])
    const long = setFormat(short, 'bo5')
    expect(long.games).toHaveLength(5)
    expect(long.games[4]).toEqual(createSeries().games[4])
  })

  it('counts the picks and bans that a shorter series would drop', () => {
    const busy = play([[4, 'them', 'ban', 'C'], [4, 'them', 'pick', 'D', 'top']], series)
    expect(countPlaced(busy.games.slice(3))).toEqual({ pick: 2, ban: 1 })
    expect(countPlaced(setFormat(busy, 'bo3').games)).toEqual({ pick: 1, ban: 0 })
  })

  it('resets one game or the whole series', () => {
    expect(resetGame(series, 0).games[0]).toEqual(createSeries().games[0])
    expect(resetGame(series, 0).games[4]).toEqual(series.games[4])
    expect(resetSeries(setFormat(series, 'bo3'))).toEqual(createSeries('bo3'))
  })
})
