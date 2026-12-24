import { describe, expect, it } from 'vitest'
import { examplePlanner } from '../data/example.ts'
import { applyNotes, type Note } from './crew.ts'
import { exampleSeries } from './example.ts'
import { lineups, play, starter } from './fixtures.ts'
import { headline } from './headline.ts'
import { levelOf, recordOf, runway, starterOf, type Level } from './runway.ts'
import { createSeries } from './series.ts'
import type { RecordLight, Starter } from './types.ts'

const teams = lineups({ mid: 'ABCDEFG' })
const mid = starterOf(teams, 'us', 'mid')

describe('lights when the role picks', () => {
  // Us: first pick in game 1. Order of turns: ban, them ban, ..., our pick, their two picks.
  const series = play([
    [1, 'them', 'ban', 'B'],
    [1, 'us', 'pick', 'A', 'mid'],
    [1, 'them', 'pick', 'C', 'mid'],
  ])

  it('discounts what came before the pick, not what came after', () => {
    const view = runway(series, 0, 'us', mid)
    expect(view.picked).toBe('A')
    expect(view.options).toBe(6) // all but B
    expect(view.left).toBe(4) // now A, B and C are gone
  })

  it('depends on the turn, not on the moment it was typed in', () => {
    // A ban of the first round added later still happened before the pick.
    const later = play([[1, 'us', 'ban', 'D']], series)
    expect(runway(later, 0, 'us', mid).options).toBe(5)
  })

  it('counts what is left now while the role has not picked', () => {
    const other = starterOf(lineups({ bot: 'BCX' }), 'us', 'bot')
    expect(runway(series, 0, 'us', other)).toMatchObject({ picked: null, options: 1, left: 1 })
  })
})

describe('the pick of a role', () => {
  const both = lineups({ mid: 'AB', bot: 'AC' }, { mid: 'AD' })
  const series = play([[2, 'us', 'pick', 'A', 'mid']])
  const stateOfA = (game: number, side: 'us' | 'them', role: 'mid' | 'bot') =>
    runway(series, game, side, starterOf(both, side, role)).lights[0]!.state

  it('is told apart from champions spent before, only on the runway that picked it', () => {
    expect(stateOfA(1, 'us', 'mid')).toEqual({ kind: 'picked' })
    expect(stateOfA(1, 'us', 'bot')).toEqual({ kind: 'used', game: 1 })
    expect(stateOfA(1, 'them', 'mid')).toEqual({ kind: 'used', game: 1 })
    expect(stateOfA(2, 'us', 'mid')).toEqual({ kind: 'used', game: 1 })
  })

  it('stops counting as a pick when an earlier game locks it', () => {
    const edited = play([[1, 'them', 'pick', 'A', 'mid']], series)
    const view = runway(edited, 1, 'us', starterOf(both, 'us', 'mid'))
    expect(view).toMatchObject({ picked: 'A', pickedBefore: 0 })
    expect(view.lights[0]!.state).toEqual({ kind: 'used', game: 0 })
  })

  it('can be a champion outside the comfort pool', () => {
    const odd = play([[1, 'us', 'pick', 'Z', 'mid']])
    const view = runway(odd, 0, 'us', starterOf(both, 'us', 'mid'))
    expect(view).toMatchObject({ picked: 'Z', pickedBefore: null, options: 2, left: 2 })
  })
})

describe('levels', () => {
  it('turns amber at 4 and red at 2', () => {
    expect([5, 4, 3, 2, 0].map((left) => levelOf(left, 'known'))).toEqual([
      'clear',
      'low',
      'low',
      'critical',
      'critical',
    ])
  })

  it.each([
    ['nobody confirmed', { player: null, recordedGames: 0, windowGames: 0 }, 'open-spot'],
    ['no games at all', { recordedGames: 0, windowGames: 0 }, 'no-games'],
    ['games in another role', { manualPool: true }, 'new-role'],
    ['only old games', { windowGames: 0 }, 'no-recent-games'],
    ['14 games', { windowGames: 14 }, 'small-sample'],
    ['15 games', { windowGames: 15 }, 'known'],
  ] as const)('classifies the record: %s', (_, overrides, expected) => {
    expect(recordOf(starter('top', '', overrides))).toBe(expected)
  })

  it('never raises an alert when the record is too short', () => {
    const rookie = starter('top', 'AB', { windowGames: 9 })
    const view = runway(createSeries(), 0, 'us', rookie)
    expect(view).toMatchObject({ options: 2, record: 'small-sample', level: 'unknown' })
  })

  it('never raises an alert for a player without data', () => {
    const newcomer = starter('top', '', { recordedGames: 0, windowGames: 0 })
    expect(runway(createSeries(), 4, 'us', newcomer).level).toBe('unknown')
  })
})

describe('what is to practice', () => {
  const RANK: Record<Level, number> = { clear: 0, low: 1, critical: 2, unknown: -1 }
  const note = (championId: string, change: Note['change']): Note => ({ championId, change, marked: false })
  const mark = (who: Starter, count: number, others: Note[] = []) =>
    applyNotes(who as Starter<RecordLight>, [...others, ...Array.from({ length: count }, (_, index) => note(`practice ${index}`, 'practice'))])
  const levelAt = (who: Starter) => runway(createSeries(), 0, 'us', who).level

  it('counts, and can lower an alert', () => {
    const short = starter('mid', 'AB')
    expect([0, 1, 2, 3].map((count) => levelAt(mark(short, count)))).toEqual(['critical', 'low', 'low', 'clear'])
    expect(runway(createSeries(), 0, 'us', mark(short, 3)).options).toBe(5)
  })

  it.each([
    ['nobody confirmed', { player: null, recordedGames: 0, windowGames: 0 }],
    ['no games at all', { recordedGames: 0, windowGames: 0 }],
    ['games in another role', { manualPool: true }],
    ['only old games', { windowGames: 0 }],
    ['14 games', { windowGames: 14 }],
  ])('never raises one where nobody knows what the player takes: %s', (_, overrides) => {
    const who = starter('mid', '', overrides)
    for (const count of [1, 2, 3, 5]) {
      const view = runway(createSeries(), 0, 'us', mark(who, count))
      expect(view).toMatchObject({ level: 'unknown', options: count, edited: true })
      const teams = lineups({ mid: mark(who, count) })
      expect(headline(createSeries(), teams)).toMatchObject({ kind: 'no-data' })
      expect(headline(createSeries(), teams).unknown.map(({ starter: { role } }) => role)).toContain('mid')
    }
    // Once the coach writes what the player takes there is something to judge, and what is to practice counts in it.
    const listed = [note('A', 'added')]
    expect([0, 2, 4].map((count) => levelAt(mark(who, count, listed)))).toEqual(['critical', 'low', 'clear'])
  })

  it('never leaves any runway of a series worse than it was', () => {
    for (const us of examplePlanner.teams) {
      for (const them of examplePlanner.teams) {
        if (us === them) continue
        const series = exampleSeries({ us, them })
        for (const side of [us, them]) {
          for (const who of side.starters) {
            for (let game = 0; game < series.games.length; game++) {
              const before = runway(series, game, side === us ? 'us' : 'them', who).level
              for (const count of [1, 2, 4]) {
                const after = runway(series, game, side === us ? 'us' : 'them', mark(who, count)).level
                if (before === 'unknown') expect(after).toBe('unknown')
                else expect(RANK[after]).toBeLessThanOrEqual(RANK[before])
              }
            }
          }
        }
      }
    }
  })
})
