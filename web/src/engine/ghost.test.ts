import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { RolePicks } from '../data/ghost.ts'
import { play } from './fixtures.ts'
import { candidates, drawOne, ghostTurn } from './ghost.ts'
import { createSeries } from './series.ts'
import { ROLES, type Role } from './types.ts'

const league = (picks: Partial<Record<Role, Record<string, number>>>) =>
  Object.fromEntries(
    ROLES.map((role): [Role, RolePicks] => {
      const champions = Object.entries(picks[role] ?? {})
      return [role, { champions, picks: champions.reduce((sum, [, count]) => sum + count, 0) }]
    }),
  ) as Record<Role, RolePicks>
const names = (list: ReturnType<typeof candidates>) => list.map(({ championId }) => championId)

describe('the five candidates', () => {
  it('are different champions: one that fits two roles takes one place and says both', () => {
    const list = candidates(['top', 'mid'], new Set(), league({ mid: { A: 5, B: 5 }, top: { A: 4, C: 6 } }))
    expect(names(list)).toEqual(['A', 'C', 'B'])
    expect(list[0]!.score).toBeCloseTo(0.9)
    expect(list[0]!.roles).toEqual([
      { role: 'mid', picks: 5, of: 10 },
      { role: 'top', picks: 4, of: 10 },
    ])
  })

  it('leave out what is gone, the roles already picked and the sixth', () => {
    const picks = league({ mid: { A: 8, B: 7, C: 6, D: 5, E: 4, F: 3, G: 2 }, top: { Z: 9 } })
    expect(names(candidates(['mid'], new Set(['A', 'C']), picks))).toEqual(['B', 'D', 'E', 'F', 'G'])
    expect(candidates([], new Set(), picks)).toEqual([])
  })

  it('go in the order of their ID when they are even', () => {
    expect(names(candidates(['bot'], new Set(), league({ bot: { B: 1, A: 1 } })))).toEqual(['A', 'B'])
  })
})

describe('the turn that Ghost Draft can play', () => {
  it('is a pick of the rival, with the roles that they have left', () => {
    const series = play([
      [1, 'them', 'pick', 'X', 'mid'],
      [2, 'them', 'ban', 'B'],
      [2, 'us', 'pick', 'C', 'top'],
    ])
    expect(ghostTurn(series, 0, 'them', 8)).toEqual({
      kind: 'pick',
      slot: 8,
      open: ['top', 'jungle', 'bot', 'support'],
      gone: new Set(['X']),
    })
    // In Game 2 the champion of Game 1 is gone too, with the bans and picks of that draft.
    expect(ghostTurn(series, 1, 'them', 6)).toMatchObject({ gone: new Set(['X', 'B', 'C']), open: ROLES })
  })

  it('says what the draft waits for when it is not one, and where the next one is', () => {
    const empty = createSeries()
    // In Game 1 we pick first: their first ban is turn 2 and their first pick turn 8.
    expect(ghostTurn(empty, 0, 'them', null)).toEqual({ kind: 'other-team', next: 7 })
    expect(ghostTurn(empty, 0, 'them', 1)).toEqual({ kind: 'ban', next: 7 })
    const all = { ...empty, games: empty.games.map((game) => ({ ...game, slots: game.slots.map((_, i) => ({ championId: `c${i}`, role: 'top' as const })) })) }
    expect(ghostTurn(all, 0, 'them', null)).toEqual({ kind: 'complete', next: null })
  })
})

it('draws one of the five, the likelier ones more often', () => {
  const list = candidates(['mid'], new Set(), league({ mid: { A: 6, B: 3, C: 1 } }))
  const drawn = Array.from({ length: 100 }, (_, i) => drawOne(list, (i + 0.5) / 100)!.championId)
  expect(['A', 'B', 'C'].map((name) => drawn.filter((one) => one === name).length)).toEqual([60, 30, 10])
  expect(drawOne([], 0.5)).toBeNull()
})

/** Local only: `uv run python -m ingest.parity` writes it into derived/, which git ignores. */
const FILE = new URL('../../../derived/parity/ghost.json', import.meta.url)

it.skipIf(!existsSync(FILE))('gives the same list as Python for every pick of the LCS 2026', () => {
  const { series, turns } = JSON.parse(readFileSync(FILE, 'utf-8')) as {
    series: Record<string, Record<Role, RolePicks>>
    turns: { series: string; open: Role[]; gone: string[]; champion: string; listed: [string, Role[]][] }[]
  }
  let hits = 0
  const different: number[] = []
  turns.forEach((turn, index) => {
    const list = candidates(turn.open, new Set(turn.gone), series[turn.series]!)
    const ours = list.map(({ championId, roles }) => [championId, roles.map(({ role }) => role)])
    if (JSON.stringify(ours) !== JSON.stringify(turn.listed)) different.push(index)
    if (names(list).includes(turn.champion)) hits++
  })
  expect(different).toEqual([])
  // The number on the screen, counted again here.
  expect([hits, turns.length]).toEqual([852, 2120])
})
