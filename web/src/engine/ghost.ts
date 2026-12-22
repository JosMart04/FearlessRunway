import type { RolePicks } from '../data/ghost.ts'
import { TURNS, turnSide } from './draft.ts'
import { nextTurn, pickSlot, playedBefore, type GameDraft, type Series } from './series.ts'
import { ROLES, type Role, type Side } from './types.ts'

/**
 * Five likely champions for a pick, by the rule of `ingest/ghost.py`: how often pros picked each one in
 * the roles that are still open. It never looks at the team that picks, so it is not about its habits.
 */
export const SHOWN = 5
/** A second role is said when it gives at least this share of what the first one gives. */
const SECOND_ROLE = 0.25
/** Beyond nine decimals, a difference is rounding. */
const PRECISION = 1e9

export interface GhostRole {
  role: Role
  /** Times the role picked it, out of all its picks. */
  picks: number
  of: number
}

export interface Candidate {
  championId: string
  score: number
  /** The likeliest first. */
  roles: GhostRole[]
}

const rounded = (value: number) => Math.round(value * PRECISION) / PRECISION

/** A champion that fits two roles takes one place, and its score is the sum of both. */
export function candidates(
  open: readonly Role[],
  gone: ReadonlySet<string>,
  league: Record<Role, RolePicks>,
): Candidate[] {
  const roles = new Map<string, GhostRole[]>()
  for (const role of open) {
    const { picks: of, champions } = league[role]
    for (const [championId, picks] of champions) {
      if (gone.has(championId)) continue
      roles.set(championId, [...(roles.get(championId) ?? []), { role, picks, of }])
    }
  }
  const share = ({ picks, of }: GhostRole) => picks / of
  return [...roles]
    .map(([championId, all]): Candidate => {
      const [main, second] = all.toSorted(
        (a, b) => rounded(share(b)) - rounded(share(a)) || ROLES.indexOf(a.role) - ROLES.indexOf(b.role),
      )
      const both = second !== undefined && share(second) >= SECOND_ROLE * share(main!)
      return {
        championId,
        score: rounded(all.reduce((sum, one) => sum + share(one), 0)),
        roles: both ? [main!, second] : [main!],
      }
    })
    .toSorted((a, b) => b.score - a.score || (a.championId < b.championId ? -1 : 1))
    .slice(0, SHOWN)
}

/** What the draft waits for, seen from the team that Ghost Draft plays. */
export type GhostTurn =
  | { kind: 'pick'; slot: number; open: Role[]; gone: Set<string> }
  /** Not a pick of that team. `next` is its first pick still empty, if any is left. */
  | { kind: 'ban' | 'other-team' | 'complete'; next: number | null }

export function ghostTurn(series: Series, game: number, side: Side, chosen: number | null): GhostTurn {
  const draft = series.games[game]!
  const slot = chosen ?? nextTurn(draft)
  const next = nextPick(draft, side)
  if (slot === null) return { kind: 'complete', next }
  if (turnSide(slot, draft.firstPick) !== side) return { kind: 'other-team', next }
  if (TURNS[slot]!.kind === 'ban') return { kind: 'ban', next }
  const gone = new Set(playedBefore(series, game).keys())
  for (const [index, placement] of draft.slots.entries()) {
    if (placement && index !== slot) gone.add(placement.championId)
  }
  return { kind: 'pick', slot, open: ROLES.filter((role) => pickSlot(draft, side, role) === null), gone }
}

const nextPick = (draft: GameDraft, side: Side): number | null => {
  const slot = TURNS.findIndex(
    ({ kind }, index) =>
      kind === 'pick' && !draft.slots[index] && turnSide(index, draft.firstPick) === side,
  )
  return slot < 0 ? null : slot
}

/** One of the list, the likelier ones more often. `random` goes from 0 to 1, without reaching it. */
export function drawOne(list: readonly Candidate[], random: number): Candidate | null {
  let left = random * list.reduce((sum, { score }) => sum + score, 0)
  for (const one of list) {
    left -= one.score
    if (left < 0) return one
  }
  return list.at(-1) ?? null
}
