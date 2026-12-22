/** Invented lineups for the engine tests. */

import { clearSlot, createSeries, nextSlot, place, type Series } from './series.ts'
import { ROLES, type ActionKind, type Lineups, type Role, type Side, type Starter } from './types.ts'

/** A player whose comfort champions are the letters of `pool`, most recent first. */
export const starter = (role: Role, pool = '', overrides: Partial<Starter> = {}): Starter => ({
  role,
  player: `${role} player`,
  playerId: role,
  manualPool: false,
  recordedGames: 60,
  recordedRole: role,
  windowGames: 40,
  lights: [...pool].map((championId, index) => ({
    championId,
    games: 2 + index,
    lastPlayed: '2030-01-01',
  })),
  ...overrides,
})

/** Roles left out are players without a single game on record. */
type Pools = Partial<Record<Role, string | Starter>>

const team = (name: string, pools: Pools) => ({
  name,
  starters: ROLES.map((role) => {
    const pool = pools[role]
    if (typeof pool === 'object') return pool
    return pool ? starter(role, pool) : starter(role, '', { recordedGames: 0, windowGames: 0 })
  }),
})

export const lineups = (us: Pools, them: Pools = {}): Lineups => ({
  us: team('Harbor', us),
  them: team('Summit', them),
})

type Step = [game: number, side: Side, kind: ActionKind, championId: string, role?: Role]

/** Plays steps in order, each in the next free turn of its team. Games count from 1. */
export function play(steps: Step[], series: Series = createSeries()): Series {
  for (const [game, side, kind, championId, role = null] of steps) {
    const slot = nextSlot(series.games[game - 1]!, kind, side)!
    const result = place(series, game - 1, slot, { championId, role })
    if (!result.ok) throw new Error(`${championId} in game ${game}: ${result.reason}`)
    series = result.series
  }
  return series
}

export function remove(series: Series, game: number, championId: string): Series {
  const slot = series.games[game - 1]!.slots.findIndex((p) => p?.championId === championId)
  return clearSlot(series, game - 1, slot)
}
