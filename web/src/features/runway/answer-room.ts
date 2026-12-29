import type { Planner } from '../../data/planner.ts'
import { cellsOf, effectOf, gamesOpen } from '../../engine/one-role.ts'
import { recordOf, starterOf } from '../../engine/runway.ts'
import type { Series } from '../../engine/series.ts'
import type { Light, Lineups, Role } from '../../engine/types.ts'
import type { Unlit } from '../../engine/unlit.ts'
import { countsCopy, effectCopy, evidenceCopy, GAMES_COPY, openInCopy, PRACTICE_NOTE } from './one-role-copy.ts'
import type { NameOfPick } from './real-copy.ts'

/** What the box says of an unlit champion under its buttons, for each answer. */
export function saidOf(championId: string, answer: 'added' | 'practice' | null, plan: Plan, lineups: Lineups, role: Role, name: string): string {
  const { series, who } = plan
  const seat = { side: 'us' as const, role }
  const open =
    answer === null
      ? openInCopy({ championId, side: 'us', cells: cellsOf(series, seat, championId, false) }, series, lineups, role, who)
      : countsCopy(name, gamesOpen(series, seat, championId), series.games.length)
  const effects = effectOf(series, lineups, role, championId)
  // Without a record there is no alert to speak of while the list is being written.
  const isKnown = recordOf(starterOf(lineups, 'us', role)) === 'known'
  const effect = effectCopy(isKnown ? effects : effects.map((one) => ({ ...one, before: 'unknown' as const })), answer !== null)
  return [open, effect, answer === 'practice' && PRACTICE_NOTE].filter(Boolean).join(' ')
}

interface Plan {
  series: Series
  who: NameOfPick
}

interface Source {
  unlit: Unlit[]
  /** With nothing planned and with the series: the box is as high in one as in the other. */
  plans: Plan[]
  lineups: Lineups
  role: Role
  planner: Planner
  championName: (id: string) => string
}

/**
 * While the games of the player are on their way, in letters: the size of the longest ones of most players. Without it
 * the games of the plan would go up when they arrive.
 */
export const USUAL_ROOM = { effect: 'n '.repeat(62), evidence: 'n '.repeat(90) }

/** How many of the longest texts of a champion are measured. The font is not of one width: the longest can be another. */
const MEASURED = 3

/**
 * Every long text that the box can come to have, for the box to be as high as the highest from the start. Otherwise
 * the five games would move when a champion is pressed, and that is what has to be looked at. It does not depend on what
 * the staff has answered already: each champion is tried with none, some and all of the others turned on.
 */
export function roomsOf({ unlit, plans, lineups, role, planner, championName }: Source): { effect: string; evidence: string }[] {
  const ours = starterOf(lineups, 'us', role)
  const theirs = starterOf(lineups, 'them', role)
  const old = new Set(unlit.map(({ championId }) => championId))
  const record = ours.lights.filter(({ championId }) => !old.has(championId))
  const withThese = (ids: string[]): Lineups => {
    const lights = [...record, ...ids.map((championId): Light => ({ championId, games: null, lastPlayed: null, added: true }))]
    const starters = lineups.us.starters.map((one) => (one.role === role ? { ...ours, lights } : one))
    return { ...lineups, us: { ...lineups.us, starters } }
  }
  const counts = [...new Set([0, 1, 2, unlit.length - 1])]
  return unlit.flatMap((one) => {
    const { championId } = one
    const others = unlit.map((other) => other.championId).filter((id) => id !== championId)
    const said = new Set(
      counts.flatMap((count) =>
        plans.flatMap((plan) =>
          ([null, 'added', 'practice'] as const).map((answer) =>
            saidOf(championId, answer, plan, withThese(others.slice(0, count)), role, championName(championId)),
          ),
        ),
      ),
    )
    const evidence = `${evidenceCopy(one, ours, theirs, planner)} ${GAMES_COPY}`
    return [...said].toSorted((a, b) => b.length - a.length).slice(0, MEASURED).map((effect) => ({ effect, evidence }))
  })
}
