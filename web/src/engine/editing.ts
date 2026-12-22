import { slotsOf, TURNS } from './draft.ts'
import {
  createSeries,
  GAMES,
  playedBefore,
  withGame,
  type Format,
  type GameDraft,
  type Series,
} from './series.ts'
import { SIDES, type ActionKind, type Side } from './types.ts'

/** A champion placed in a game that an earlier game has since locked. */
export interface Conflict {
  game: number
  slot: number
  championId: string
  /** Game where it is played first. */
  playedIn: number
}

/** Editing an earlier game never deletes later work: it marks what no longer holds. */
export function conflicts(series: Series): Conflict[] {
  return series.games.flatMap((draft, game) => {
    const played = playedBefore(series, game)
    return draft.slots.flatMap((placement, slot) => {
      const playedIn = placement ? played.get(placement.championId) : undefined
      return placement && playedIn !== undefined
        ? [{ game, slot, championId: placement.championId, playedIn }]
        : []
    })
  })
}

/**
 * Records who picks first, which stops being an assumption. Every pick and ban moves to the
 * same turn of its own team under the new order.
 */
export function setFirstPick(series: Series, game: number, firstPick: Side): Series {
  const draft = series.games[game]!
  if (draft.firstPick === firstPick) {
    return draft.firstPickAssumed
      ? withGame(series, game, { ...draft, firstPickAssumed: false })
      : series
  }
  const slots = [...draft.slots]
  for (const side of SIDES) {
    for (const kind of ['pick', 'ban'] as const) {
      const before = slotsOf(kind, side, draft.firstPick)
      slotsOf(kind, side, firstPick).forEach((slot, index) => {
        slots[slot] = draft.slots[before[index]!]!
      })
    }
  }
  return withGame(series, game, { firstPick, firstPickAssumed: false, slots })
}

export const resetGame = (series: Series, game: number): Series =>
  withGame(series, game, { ...series.games[game]!, slots: TURNS.map(() => null) })

export const resetSeries = (series: Series): Series => createSeries(series.format)

/** How much work a change would throw away. */
export function countPlaced(games: readonly GameDraft[]): Record<ActionKind, number> {
  const count = { pick: 0, ban: 0 }
  for (const { slots } of games) {
    slots.forEach((placement, slot) => placement && count[TURNS[slot]!.kind]++)
  }
  return count
}

/** Going from five games to three drops the last two. Undo brings them back. */
export function setFormat(series: Series, format: Format): Series {
  const games = createSeries(format).games.map((empty, index) => series.games[index] ?? empty)
  return { format, games: games.slice(0, GAMES[format]) }
}
