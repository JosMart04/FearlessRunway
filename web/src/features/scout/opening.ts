import { apply } from '../../engine/decision.ts'
import { TURNS } from '../../engine/draft.ts'
import { playedBefore, type Series } from '../../engine/series.ts'
import type { Lineups, Role, Side } from '../../engine/types.ts'
import { banRefusedCopy } from '../runway/copy.ts'
import type { Focus } from '../runway/focus.ts'

/** A ban to look at in Runway: whose, of which champion, and the player it touches. */
export interface BanToOpen {
  ban: Side
  championId: string
  side: Side
  role: Role
}

/**
 * Why a champion cannot be banned in this game, short enough to go next to it. Null when it can. A game with no
 * bans left is not said here: that is of the game and not of the champion, and Runway says it when it opens.
 * The short one is for the narrow columns.
 */
export function blockedBanCopy(championId: string, series: Series, game: number, short = false): string | null {
  const start = short ? 'No ban' : `Not possible in Game ${game + 1}`
  const played = playedBefore(series, game).get(championId)
  if (played !== undefined) return `${start}: played in Game ${played + 1}`
  const slot = series.games[game]!.slots.findIndex((placed) => placed?.championId === championId)
  if (slot < 0) return null
  return `${start}: already ${TURNS[slot]!.kind === 'pick' ? 'picked' : 'banned'}`
}

/**
 * How Runway opens with a ban ready to confirm: its turn chosen, so it is the main action and its
 * cost shows. It places nothing. When the ban is not possible in this game, it says why.
 */
export function openingOf(
  { ban, ...target }: BanToOpen,
  { series, game, lineups, name }: { series: Series; game: number; lineups: Lineups; name: string },
): { focus: Focus; turn: number | null } {
  const { championId } = target
  const result = apply(series, game, { kind: 'ban', side: ban, championId, role: null })
  return result.ok
    ? { focus: { kind: 'champion', ...target }, turn: result.slot }
    : {
        focus: {
          kind: 'champion',
          ...target,
          note: banRefusedCopy(result.reason, lineups[ban].name, name, game),
        },
        turn: null,
      }
}
