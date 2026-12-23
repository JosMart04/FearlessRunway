import { slotsOf, TURNS, turnSide } from './draft.ts'
import type { ActionKind, Role, Side } from './types.ts'

export type Format = 'bo3' | 'bo5'
export const GAMES: Record<Format, number> = { bo3: 3, bo5: 5 }

export interface Placement {
  championId: string
  /** Who plays it. Bans have no role. */
  role: Role | null
}

export interface GameDraft {
  firstPick: Side
  /** Nobody has confirmed who picks first in this game. */
  firstPickAssumed: boolean
  /** One entry per turn. The order guides, it does not force: any turn can stay empty. */
  slots: readonly (Placement | null)[]
}

export interface Series {
  format: Format
  games: readonly GameDraft[]
}

export type Refusal =
  | 'played-earlier'
  | 'already-in-draft'
  | 'role-taken'
  | 'draft-full'
  /** The turn is of the other team, is not for this kind of action, or does not exist. */
  | 'wrong-turn'
  /** A pick that nobody plays. */
  | 'no-role'

export type Placed = { ok: true; series: Series } | { ok: false; reason: Refusal }

/** First pick alternates until the coach says otherwise, game by game. */
const emptyGame = (index: number): GameDraft => ({
  firstPick: index % 2 === 0 ? 'us' : 'them',
  firstPickAssumed: true,
  slots: TURNS.map(() => null),
})

export const createSeries = (format: Format = 'bo5'): Series => ({
  format,
  games: Array.from({ length: GAMES[format] }, (_, index) => emptyGame(index)),
})

/** Champions locked by Fearless when a game starts, with the game where each was first played. */
export function playedBefore(series: Series, game: number): Map<string, number> {
  const played = new Map<string, number>()
  series.games.slice(0, game).forEach((draft, index) => {
    draft.slots.forEach((placement, slot) => {
      if (placement && TURNS[slot]!.kind === 'pick' && !played.has(placement.championId)) {
        played.set(placement.championId, index)
      }
    })
  })
  return played
}

/** Where a champion is picked, in a game or in the ones before it. Null when nobody has picked it by then. */
export function pickOf(series: Series, game: number, championId: string): { game: number; slot: number } | null {
  for (const [index, { slots }] of series.games.slice(0, game + 1).entries()) {
    const slot = slots.findIndex((placed, turn) => placed?.championId === championId && TURNS[turn]!.kind === 'pick')
    if (slot >= 0) return { game: index, slot }
  }
  return null
}

/** Where a role's pick sits in a game, or null when it has not picked yet. */
export function pickSlot(draft: GameDraft, side: Side, role: Role): number | null {
  const slot = slotsOf('pick', side, draft.firstPick).find(
    (candidate) => draft.slots[candidate]?.role === role,
  )
  return slot ?? null
}

/**
 * Where a draft goes on, among some of its turns: the first empty one after the last one filled, or the
 * first gap when nothing is left after it. It never guesses what a coach meant to leave empty.
 */
function goesOn({ slots }: GameDraft, turns: readonly number[]): number | null {
  const isEmpty = (slot: number) => !slots[slot]
  const last = turns.findLastIndex((slot) => !isEmpty(slot))
  return turns.slice(last + 1).find(isEmpty) ?? turns.find(isEmpty) ?? null
}

const EVERY_TURN = TURNS.map((_, slot) => slot)
const PICK_TURNS = EVERY_TURN.filter((slot) => TURNS[slot]!.kind === 'pick')

/** The turn that the draft waits for. Skipping bans, only picks are looked at. Null when all are filled. */
export const nextTurn = (draft: GameDraft, { skipBans = false } = {}): number | null =>
  goesOn(draft, skipBans ? PICK_TURNS : EVERY_TURN)

/** The same inside the picks, or the bans, of one team. */
export const nextSlot = (draft: GameDraft, kind: ActionKind, side: Side): number | null =>
  goesOn(draft, slotsOf(kind, side, draft.firstPick))

/** Why a champion cannot go in a turn, or null when it can. */
export function refusal(
  series: Series,
  game: number,
  slot: number,
  { championId, role }: Placement,
): Refusal | null {
  const draft = series.games[game]!
  const turn = TURNS[slot]
  if (!turn) return 'wrong-turn'
  if (turn.kind === 'pick' && !role) return 'no-role'
  if (playedBefore(series, game).has(championId)) return 'played-earlier'
  if (draft.slots.some((other, index) => index !== slot && other?.championId === championId)) {
    return 'already-in-draft'
  }
  if (turn.kind === 'pick' && role) {
    const taken = pickSlot(draft, turnSide(slot, draft.firstPick), role)
    if (taken !== null && taken !== slot) return 'role-taken'
  }
  return null
}

export function place(series: Series, game: number, slot: number, placement: Placement): Placed {
  const reason = refusal(series, game, slot, placement)
  if (reason) return { ok: false, reason }
  const role = TURNS[slot]!.kind === 'pick' ? placement.role : null
  return { ok: true, series: withSlot(series, game, slot, { ...placement, role }) }
}

export const clearSlot = (series: Series, game: number, slot: number): Series =>
  withSlot(series, game, slot, null)

function withSlot(series: Series, game: number, slot: number, placement: Placement | null): Series {
  const draft = series.games[game]!
  return withGame(series, game, { ...draft, slots: draft.slots.with(slot, placement) })
}

export const withGame = (series: Series, game: number, draft: GameDraft): Series => ({
  ...series,
  games: series.games.with(game, draft),
})
