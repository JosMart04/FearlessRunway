import { chanceAt, type CurveRange } from './curve.ts'
import { nextSlot, pickSlot, place, type Refusal, type Series } from './series.ts'
import { runway, teamRunways, type Level, type Runway } from './runway.ts'
import { SIDES, type ActionKind, type Lineups, type Role, type Side } from './types.ts'

export interface Action {
  kind: ActionKind
  side: Side
  championId: string
  role: Role | null
  /** A turn chosen by the coach. By default, the next free one of that team. */
  slot?: number
}

export type Applied =
  | { ok: true; series: Series; slot: number }
  | { ok: false; reason: Refusal }

/** Places a champion. A role that has already picked changes its pick in the same turn. */
export function apply(series: Series, game: number, action: Action): Applied {
  const { kind, side, championId, role } = action
  const draft = series.games[game]!
  const current = kind === 'pick' && role ? pickSlot(draft, side, role) : null
  const slot = action.slot ?? current ?? nextSlot(draft, kind, side)
  if (slot === null) return { ok: false, reason: 'draft-full' }
  const result = place(series, game, slot, { championId, role })
  return result.ok ? { ...result, slot } : result
}

/** What one runway loses in one game. */
export interface Cost {
  side: Side
  role: Role
  player: string | null
  game: number
  from: number
  to: number
  levelBefore: Level
  level: Level
}

/** Lights that would go out in both teams, from this game to the end of the series. */
export function costOf(series: Series, lineups: Lineups, game: number, action: Action): Cost[] {
  const result = apply(series, game, action)
  if (!result.ok) return []
  const costs: Cost[] = []
  for (const side of SIDES) {
    for (const starter of lineups[side].starters) {
      const { role, player } = starter
      for (let current = game; current < series.games.length; current++) {
        // The role that picks spends its turn now: its cost starts in the next game.
        if (current === game && action.side === side && action.role === role) continue
        const before = runway(series, current, side, starter)
        const after = runway(result.series, current, side, starter)
        if (before.options === after.options) continue
        costs.push({
          side,
          role,
          player,
          game: current,
          from: before.options,
          to: after.options,
          levelBefore: before.level,
          level: after.level,
        })
      }
    }
  }
  return costs
}

/** Champions that are comfortable for someone in both teams. */
export function contested(lineups: Lineups): Set<string> {
  const [ours, theirs] = SIDES.map(
    (side) => new Set(lineups[side].starters.flatMap((s) => s.lights.map((l) => l.championId))),
  )
  return new Set([...ours!].filter((championId) => theirs!.has(championId)))
}

export interface Loss {
  runway: Runway
  /** Drop in the chance of a comfort pick, from 0 to 1. Null without enough games on record. */
  drop: number | null
}

export interface Pain {
  losses: Record<Side, Loss[]>
  /** Sum of the known drops of each team. Null when none is known. */
  total: Record<Side, number | null>
  hurtsMore: Side | 'even' | null
}

/** How far down the curve each team moves if this champion disappears from a game. */
export function painOf(
  series: Series,
  lineups: Lineups,
  game: number,
  championId: string,
  curve: readonly CurveRange[],
): Pain {
  const losses = { us: [] as Loss[], them: [] as Loss[] }
  const total: Pain['total'] = { us: null, them: null }
  for (const side of SIDES) {
    for (const view of teamRunways(series, game, side, lineups)) {
      const light = view.lights.find((candidate) => candidate.championId === championId)
      if (light?.state.kind !== 'available') continue
      const now = chanceAt(curve, view.left)
      const without = chanceAt(curve, view.left - 1)
      const drop = view.record === 'known' && now && without ? now.rate - without.rate : null
      losses[side].push({ runway: view, drop })
      if (drop !== null) total[side] = (total[side] ?? 0) + drop
    }
  }
  return { losses, total, hurtsMore: compare(total) }
}

function compare({ us, them }: Pain['total']): Pain['hurtsMore'] {
  if (us === null || them === null) return null
  const difference = Math.round(us * 100) - Math.round(them * 100)
  if (difference === 0) return 'even'
  return difference > 0 ? 'us' : 'them'
}
