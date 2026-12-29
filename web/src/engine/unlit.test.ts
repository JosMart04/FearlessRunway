import { describe, expect, it } from 'vitest'
import type { PlayedGame } from '../data/planner.ts'
import { applyNotes } from './crew.ts'
import { starter } from './fixtures.ts'
import { HAS_REAL_DATA, realData } from './real-data.ts'
import type { RecordLight, Starter } from './types.ts'
import { playedOnce, unlitOf } from './unlit.ts'

const FIRST = '2026-01-23'
const on = (...days: string[]) => days.map((day): PlayedGame => [day, 'Cup', 1])
const nameOf = (id: string) => id
const loki = starter('mid', 'AB', { player: 'Loki' })
const of = (games: Record<string, PlayedGame[]>, who: Starter = loki) => ({ starter: who, games, firstDay: FIRST, nameOf })
const ids = (games: Record<string, PlayedGame[]>, who?: Starter) => unlitOf(of(games, who)).map(({ championId }) => championId)

describe('unlit champions', () => {
  it('have two games or more before the year, and fewer than two in it', () => {
    expect(ids({ C: on('2025-05-01', '2025-04-01') })).toEqual(['C'])
    expect(ids({ C: on('2025-05-01') })).toEqual([])
    expect(ids({ C: on('2026-03-01', '2025-05-01', '2025-04-01') })).toEqual(['C'])
    expect(ids({ C: on('2026-03-02', '2026-03-01', '2025-05-01', '2025-04-01') })).toEqual([])
    // The first day of the year is in it.
    expect(ids({ C: on(FIRST, '2026-01-22') })).toEqual([])
    expect(ids({ C: on('2026-01-22', '2026-01-21') })).toEqual(['C'])
  })

  it('are never what the record already has, whatever the coach took out or wrote', () => {
    const games = { A: on('2025-05-01', '2025-04-01'), C: on('2025-05-01', '2025-04-01') }
    expect(ids(games)).toEqual(['C'])
    const edited = applyNotes(loki as Starter<RecordLight>, [
      { championId: 'A', change: 'removed', marked: false },
      { championId: 'C', change: 'added', marked: false },
    ])
    // An answer leaves it in its place.
    expect(ids(games, edited)).toEqual(['C'])
  })

  it('go by games, then by the last one, then by name', () => {
    expect(
      ids({
        Z: on('2025-05-01', '2025-04-01'),
        Y: on('2025-06-01', '2025-04-01'),
        X: on('2025-05-01', '2025-04-01'),
        W: on('2025-03-03', '2025-03-02', '2025-03-01'),
      }),
    ).toEqual(['W', 'Y', 'X', 'Z'])
  })

  it('are of nobody without a record in the role', () => {
    const games = { C: on('2025-05-01', '2025-04-01') }
    expect(ids(games, { ...loki, manualPool: true })).toEqual([])
    expect(ids(games, { ...loki, player: null })).toEqual([])
    expect(ids(games, { ...loki, recordedGames: 0 })).toEqual([])
    // Nothing in the year is a record all the same: those games are what is left to ask about.
    expect(ids(games, { ...loki, windowGames: 0, lights: [] })).toEqual(['C'])
  })

  it('leave apart what was played once in the year', () => {
    const games = {
      A: on('2026-05-01', '2026-04-01'),
      C: on('2026-03-01', '2025-05-01', '2025-04-01'),
      D: on('2026-02-01'),
      E: on('2026-04-01', '2025-01-01'),
      F: on('2025-05-01'),
    }
    expect(playedOnce(of(games))).toEqual(['E', 'D'])
  })
})

describe.skipIf(!HAS_REAL_DATA)('with the match data', () => {
  const data = HAS_REAL_DATA ? realData() : null!
  const firstDay = '2026-01-23'
  const source = (one: Starter) => ({ starter: one, games: data.gamesOf(one.playerId ?? ''), firstDay, nameOf: data.nameOf })
  const starters = () => data.planner.teams.flatMap(({ starters: all }) => all)

  it('are 124 of the 40 starters, and 13 have none', () => {
    const counts = starters().map((one) => unlitOf(source(one)).length)
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(124)
    expect(counts.filter((count) => count === 0)).toHaveLength(13)
    expect(Math.max(...counts)).toBe(12)
  })

  it('are six for Loki, with their games and their real last day', () => {
    const loki = starters().find(({ player }) => player === 'Loki')!
    const found = unlitOf(source(loki)).map(({ championId, before, since }) => [
      data.nameOf(championId), before.length, before[0]![0], ...since.map(([day]) => day),
    ])
    expect(found).toEqual([
      ['Azir', 10, '2025-08-29'],
      ['Taliyah', 9, '2025-09-05', '2026-10-03'],
      ['Hwei', 4, '2025-08-29'],
      ['Corki', 4, '2025-06-07'],
      ['Viktor', 2, '2025-08-16', '2026-09-12'],
      ['Ahri', 2, '2025-05-17', '2026-08-30'],
    ])
    expect(playedOnce(source(loki)).map(data.nameOf)).toEqual(['Vex', 'Locke', 'Cassiopeia'])
  })
})
