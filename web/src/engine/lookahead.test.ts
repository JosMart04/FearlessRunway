import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { applyNotes } from './crew.ts'
import { lineups, play, starter } from './fixtures.ts'
import { headline } from './headline.ts'
import {
  goneBy,
  lookAhead,
  openPart,
  orderOf,
  poolSpending,
  stillOpen,
  type Reference,
} from './lookahead.ts'
import { runway, teamRunways } from './runway.ts'
import { createSeries, type Series } from './series.ts'
import { ROLES, type RecordLight, type Role, type Starter } from './types.ts'

/** Picks in 100 open games, always as mid unless told otherwise. */
const reference = (picks: Record<string, number>, as: Record<string, number[]> = {}): Reference => ({
  minimumOpen: 20,
  everybody: [100, 1000],
  spentOf: (id) => ({ count: [picks[id] ?? 0, 100], as: as[id] ?? [0, 0, picks[id] ?? 0, 0, 0] }),
})

const loki = starter('mid', 'ABCD', { player: 'Loki' })
const lane = (series: Series, who = loki) => series.games.map((_, game) => runway(series, game, 'us', who))
const left = (from: Reference | null, series: Series) =>
  lookAhead(from, series, lane(series)).map((ahead) => ahead && ahead.left)

describe('what is to practice', () => {
  const mark = (who: Starter) => applyNotes(who as Starter<RecordLight>, [{ championId: 'P', change: 'practice', marked: false }])
  const unknown = starter('mid', '', { player: 'Frog', recordedGames: 0, windowGames: 0 })

  it('says nothing of the games to come where nobody knows what the player takes', () => {
    for (const from of [reference({ P: 40 }), null]) {
      expect(lookAhead(from, createSeries(), lane(createSeries(), mark(unknown)))).toEqual(Array(5).fill(null))
      // With a record it is one more of the champions that are left.
      expect(lookAhead(from, createSeries(), lane(createSeries(), mark(loki)))[1]).not.toBeNull()
    }
  })
})

describe('the rule', () => {
  const known = reference({ A: 40, B: 20 })

  it('multiplies by what was not spent in each game without a plan', () => {
    expect(stillOpen(known, 'A', 'mid', [])).toBe(1)
    expect(stillOpen(known, 'A', 'mid', [[], []])).toBeCloseTo(0.36)
    const [first, second] = lookAhead(known, createSeries(), lane(createSeries()))
    expect(first).toBeNull()
    expect([...second!.chances]).toEqual([['A', 0.6], ['B', 0.8], ['C', 1], ['D', 1]])
    // 0.6 + 0.8 + 1 + 1, and then 0.36 + 0.64 + 1 + 1.
    expect(left(known, createSeries())).toEqual([null, 3, 3, 3, 3])
    expect(left(reference({ A: 90, B: 90, C: 50 }), createSeries())).toEqual([null, 2, 1, 1, 1])
  })

  it('a planned slot takes half of the share of its role, and both teams all of it', () => {
    expect(openPart(known, 'A', 'mid', ['mid'])).toBe(0.5)
    expect(openPart(known, 'A', 'mid', ['mid', 'mid'])).toBe(0)
    expect(openPart(known, 'A', 'mid', ['top'])).toBe(1)
    const flex = reference({ S: 40 }, { S: [30, 0, 0, 0, 10] })
    expect(openPart(flex, 'S', 'top', ['top'])).toBeCloseTo(1 - 0.75 / 2)
    expect(openPart(flex, 'S', 'top', [...ROLES, ...ROLES])).toBe(0)
    // Nobody picked it: it goes by the role of the player who has it.
    expect(openPart(known, 'Z', 'top', ['top'])).toBe(0.5)
    expect(openPart(known, 'Z', 'top', ['mid'])).toBe(1)
  })

  it('speaks with the average of all for a champion that was open in few games', () => {
    const few: Reference = { ...known, spentOf: () => ({ count: [19, 19], as: [0, 0, 19, 0, 0] }) }
    expect(stillOpen(few, 'A', 'mid', [[]])).toBe(0.9)
  })

  it('counts what is planned as certain, also when that makes the number go up', () => {
    // A nearly always goes first, and the others are of the same role.
    const early = reference({ A: 90, B: 40, C: 40, D: 40 })
    expect(left(early, createSeries())[1]).toBe(2)
    const planned = play([[1, 'us', 'pick', 'A', 'mid']])
    const [, second] = lookAhead(early, planned, lane(planned))
    expect([...second!.chances.keys()]).toEqual(['B', 'C', 'D'])
    expect(second!.chances.get('B')).toBeCloseTo(0.6 ** 0.5)
    const total = [...second!.chances.values()].reduce((sum, chance) => sum + chance, 0)
    expect(total).toBeGreaterThan(0.1 + 3 * 0.6)
  })

  it('says nothing where the role has its pick, or once everything before is planned', () => {
    const own = play([[2, 'us', 'pick', 'A', 'mid']])
    expect(left(known, own)[1]).toBeNull()
    const whole = play(
      ROLES.flatMap((role, index) => [
        [1, 'us', 'pick', `us${index}`, role] as const,
        [1, 'them', 'pick', `them${index}`, role] as const,
      ]).map((step) => [...step]),
    )
    expect(left(known, whole).slice(0, 2)).toEqual([null, null])
    expect(left(known, whole)[2]).toBe(3)
  })

  it('leaves out what is banned in that game, and only there', () => {
    const banned = play([[2, 'them', 'ban', 'C']])
    const [, second, third] = lookAhead(known, banned, lane(banned))
    expect(second!.chances.has('C')).toBe(false)
    expect(third!.chances.get('C')).toBe(1)
  })
})

describe('with old data', () => {
  it('is one spent a game, and says nothing of any champion: every lamp stays whole', () => {
    expect(left(null, createSeries())).toEqual([null, 3, 2, 1, 0])
    const [, , third] = lookAhead(null, createSeries(), lane(createSeries()))
    expect(third!.chances.size).toBe(0)
    expect(third!.method).toBe('one-a-game')
  })
})

it('changes no number, no alert and no headline', () => {
  const teams = lineups({ mid: loki }, { mid: 'AZYXWV' })
  const series = createSeries()
  const before = structuredClone(teamRunways(series, 4, 'us', teams))
  const said = headline(series, teams)
  lookAhead(reference({ A: 90, B: 90, C: 90 }), series, lane(series))
  expect(teamRunways(series, 4, 'us', teams)).toEqual(before)
  expect(headline(series, teams)).toEqual(said)
})

it('usually gone is the first game under one half', () => {
  expect(goneBy(0.6, 5)).toBe(1)
  expect(goneBy(0.5, 5)).toBe(2)
  expect(goneBy(0.16, 5)).toBe(4)
  expect(goneBy(0.15, 5)).toBeNull()
  expect(goneBy(0.2, 3)).toBeNull()
})

it('compares a champion with the pool of its player, never with every champion', () => {
  const known = reference({ A: 40, B: 20, C: 5, D: 15 })
  expect(poolSpending(known, ['A', 'B', 'C', 'D'])).toEqual([80, 400])
  // B is spent as often as the pool: it is in neither of the two.
  expect(orderOf(known, ['A', 'B', 'C', 'D'])).toEqual({ earlier: ['A'], later: ['C', 'D'] })
  expect(orderOf(known, [])).toEqual({ earlier: [], later: [] })
})

/** Written by `uv run python -m ingest.parity`. Local only: git ignores it. */
const FILE = new URL('../../../derived/parity/look-ahead.json', import.meta.url)
interface Case {
  series: string
  minimumOpen: number
  everybody: [number, number]
  champions: { id: string; spent: [number, number]; spentAs: number[] }[]
  players: {
    role: Role
    pool: string[]
    picks: (string | null)[]
    estimates: [game: number, ahead: number, planned: number][]
  }[]
}

it.skipIf(!existsSync(FILE))('matches the Python pipeline before every series of the LCS 2026', () => {
  const cases: Case[] = JSON.parse(readFileSync(FILE, 'utf-8'))
  let compared = 0
  for (const { minimumOpen, everybody, champions, players } of cases) {
    const counts = new Map(champions.map(({ id, spent, spentAs }) => [id, { count: spent, as: spentAs }]))
    const known: Reference = { minimumOpen, everybody, spentOf: (id) => counts.get(id)! }
    for (const { role, pool, picks, estimates } of players) {
      for (const [game, ahead, planned] of estimates) {
        const own = picks.slice(0, game - 1)
        const total = (some: string[], slots: Role[][]) =>
          some.reduce((sum, id) => sum + stillOpen(known, id, role, slots), 0)
        expect(total(pool, own.map(() => []))).toBeCloseTo(ahead, 9)
        const others = pool.filter((id) => !own.includes(id))
        expect(total(others, own.map((pick) => (pick ? [role] : [])))).toBeCloseTo(planned, 9)
        compared++
      }
    }
  }
  expect(compared).toBe(1153)
})
