import { apply } from '../../engine/decision.ts'
import type { Series } from '../../engine/series.ts'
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
