/**
 * The engine against the Python pipeline, pick by pick, on the real LCS 2026 drafts.
 * Local only: `uv run python -m ingest.parity` writes the file into derived/, which git ignores.
 */
import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { TURNS, turnSide } from './draft.ts'
import { conflicts, resetGame } from './editing.ts'
import { starter } from './fixtures.ts'
import { runway } from './runway.ts'
import type { Placement, Series } from './series.ts'
import { ROLES, type ActionKind, type Side } from './types.ts'

interface ParityGame {
  draft: [ActionKind, Side, championId: string][]
  picks: {
    side: Side
    player: string
    championId: string
    before: number
    atPick: number | null
  }[]
}
interface ParitySeries {
  id: string
  pools: Record<string, string[]>
  games: ParityGame[]
}

const FILE = new URL('../../../derived/parity/lcs-2026.json', import.meta.url)

/** Puts recorded actions in the 20 turns, or returns null when the record does not fit them. */
function toSlots({ draft, picks }: ParityGame): (Placement | null)[] | null {
  const slots: (Placement | null)[] = TURNS.map(() => null)
  const roles = new Map(
    (['us', 'them'] as const).flatMap((side) =>
      picks.filter((pick) => pick.side === side).map((pick, i) => [pick.championId, ROLES[i]!]),
    ),
  )
  let slot = 0
  for (const [kind, side, championId] of draft) {
    while (slot < 20 && !(TURNS[slot]!.kind === kind && turnSide(slot, 'us') === side)) slot++
    if (slot === 20) return null
    slots[slot++] = { championId, role: kind === 'pick' ? roles.get(championId)! : null }
  }
  return draft.filter(([kind]) => kind === 'pick').length === 10 ? slots : null
}

it.skipIf(!existsSync(FILE))('matches the Python pipeline on every LCS 2026 pick', () => {
  const all: ParitySeries[] = JSON.parse(readFileSync(FILE, 'utf-8'))
  const compared = { series: 0, picks: 0, skipped: [] as string[] }
  const different: string[] = []

  for (const { id, pools, games } of all) {
    const slots = games.map(toSlots)
    if (slots.includes(null)) {
      compared.skipped.push(id)
      continue
    }
    const series: Series = {
      format: 'bo5',
      games: slots.map((game) => ({ firstPick: 'us', firstPickAssumed: false, slots: game! })),
    }
    expect(conflicts(series)).toEqual([])
    compared.series++
    games.forEach((game, index) => {
      for (const side of ['us', 'them'] as const) {
        game.picks
          .filter((pick) => pick.side === side)
          .forEach((pick, i) => {
            const player = starter(ROLES[i]!, '', {
              lights: pools[pick.player]!.map((championId) => ({
                championId,
                games: 2,
                lastPlayed: '',
              })),
            })
            const before = runway(resetGame(series, index), index, side, player).left
            const { options, picked } = runway(series, index, side, player)
            compared.picks++
            if (before !== pick.before || options !== pick.atPick || picked !== pick.championId) {
              different.push(`${id} game ${index + 1} ${pick.player}`)
            }
          })
      }
    })
  }

  console.log(
    `Parity: ${compared.picks} picks in ${compared.series} of ${all.length} series. ` +
      `Records that do not fit the 20 turns: ${compared.skipped.join(', ') || 'none'}`,
  )
  expect(different).toEqual([])
  expect(compared.series).toBeGreaterThan(all.length * 0.9)
  expect(all.map(({ id }) => id)).toContain('3000378')
  expect(compared.skipped).not.toContain('3000378')
})
