import { chanceAt, type Chance, type CurveRange } from './curve.ts'
import { TURNS, turnSide } from './draft.ts'
import { nextSlot, pickSlot, place, type GameDraft, type Refusal, type Series } from './series.ts'
import { runway, teamRunways, type Level, type Runway } from './runway.ts'
import { ROLES, SIDES, type ActionKind, type Lineups, type Role, type Side } from './types.ts'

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
  if (TURNS[slot]?.kind !== kind || turnSide(slot, draft.firstPick) !== side) {
    return { ok: false, reason: 'wrong-turn' }
  }
  const result = place(series, game, slot, { championId, role })
  return result.ok ? { ...result, slot } : result
}

/** A champion, and who would play it. No role: nobody has said, and nothing in the data tells. */
export interface Target {
  championId: string
  side: Side
  role: Role | null
}

/**
 * What the main button does, and a second press on a light. The turn that waits says whether it is a ban
 * or a pick. A ban is of the team of that turn. A pick is always for the player of the light: a light of
 * ours never ends up in the other team because it was their turn.
 */
export function mainAction(draft: GameDraft, turn: number | null, target: Target): Action {
  const { championId, side, role } = target
  const owner = turn === null ? null : turnSide(turn, draft.firstPick)
  if (turn !== null && TURNS[turn]!.kind === 'ban') {
    return { kind: 'ban', side: owner!, role: null, championId, slot: turn }
  }
  const hasPicked = role !== null && pickSlot(draft, side, role) !== null
  return { kind: 'pick', side, role, championId, ...(!hasPicked && owner === side && { slot: turn! }) }
}

/** How often pros picked a champion in each role, in the order of the roles. */
export interface ProPicks {
  /** In the last 365 days. Missing where nothing of it may be known, as in a replay. */
  picks?: number[]
  /** In every game of the data, for when the last year does not tell one role from the others. */
  allPicks?: number[]
}

/** The role with the most picks among some. Null without picks, or when two are even. */
function mostPicked(picks: readonly number[] = [], among: readonly Role[]): Role | null {
  const [first, second] = among
    .map((role) => ({ role, times: picks[ROLES.indexOf(role)] ?? 0 }))
    .toSorted((a, b) => b.times - a.times)
  if (!first || first.times === 0 || first.times === second?.times) return null
  return first.role
}

/**
 * Who would play a champion that was not pressed on a runway: a player who has it, better one who has not
 * picked yet; if nobody does, the free role where pros pick it most. Null when nothing tells.
 */
export function likelyRole(
  draft: GameDraft,
  lineups: Lineups,
  side: Side,
  championId: string,
  { picks, allPicks }: ProPicks = {},
): Role | null {
  const free = ROLES.filter((role) => pickSlot(draft, side, role) === null)
  const has = (role: Role) =>
    lineups[side].starters
      .find((starter) => starter.role === role)!
      .lights.some((light) => light.championId === championId)
  return free.find(has) ?? ROLES.find(has) ?? mostPicked(picks, free) ?? mostPicked(allPicks, free)
}

/** The options of one runway in one game, before and after an action. */
export interface Cost {
  side: Side
  role: Role
  player: string | null
  game: number
  from: number
  to: number
  /** Options after it with the record alone: what the curve can speak of. */
  recorded: number
  edited: boolean
  levelBefore: Level
  level: Level
}

/**
 * Every runway whose options would change, in both teams and from this game to the last one.
 * Changing a pick can also give options back: the champion it replaces is free again.
 */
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
          recorded: after.recorded.options,
          edited: after.edited,
          levelBefore: before.level,
          level: after.level,
        })
      }
    }
  }
  return costs
}

/** Champions that are comfortable for someone in both teams. One to practice is not, for now. */
export function contested(lineups: Lineups): Set<string> {
  const [ours, theirs] = SIDES.map(
    (side) =>
      new Set(
        lineups[side].starters.flatMap(({ lights }) =>
          lights.filter(({ practice }) => !practice).map(({ championId }) => championId),
        ),
      ),
  )
  return new Set([...ours!].filter((championId) => theirs!.has(championId)))
}

export interface Loss {
  runway: Runway
  /** Only the coach says that this player can take it: the record has no chance to give. */
  added: boolean
  /** Chance of a comfort pick with what the record has left now, and with one fewer. */
  now: Chance | null
  without: Chance | null
  /** Difference between both, from 0 to 1. Null without enough games on record. */
  drop: number | null
}

export interface Pain {
  losses: Record<Side, Loss[]>
  /** Sum of the drops of each team. Null when one of them is not known. */
  total: Record<Side, number | null>
  hurtsMore: Side | 'even' | null
}

/**
 * How far down the curve each team moves if this champion leaves a game. Only the roles that
 * still have to pick count: for the others there is no choice left to make.
 */
export function painOf(
  series: Series,
  lineups: Lineups,
  game: number,
  championId: string,
  curve: readonly CurveRange[],
): Pain {
  const losses = { us: [] as Loss[], them: [] as Loss[] }
  for (const side of SIDES) {
    for (const view of teamRunways(series, game, side, lineups)) {
      const light = view.lights.find((candidate) => candidate.championId === championId)
      const decided = view.picked !== null && view.pickedBefore === null
      if (light?.state.kind !== 'available' || decided) continue
      const added = light.added === true
      const now = added ? null : chanceAt(curve, view.recorded.left)
      const without = added ? null : chanceAt(curve, view.recorded.left - 1)
      const drop = view.record === 'known' && now && without ? now.rate - without.rate : null
      losses[side].push({ runway: view, added, now, without, drop })
    }
  }
  const total = { us: sum(losses.us), them: sum(losses.them) }
  return { losses, total, hurtsMore: compare(total) }
}

const sum = (losses: Loss[]): number | null =>
  losses.reduce<number | null>(
    (total, { drop }) => (total === null || drop === null ? null : total + drop),
    0,
  )

function compare({ us, them }: Pain['total']): Pain['hurtsMore'] {
  if (us === null || them === null) return null
  const difference = Math.round(us * 100) - Math.round(them * 100)
  if (difference === 0) return 'even'
  return difference > 0 ? 'us' : 'them'
}
