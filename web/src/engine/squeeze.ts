import type { Chance, CurveRange } from './curve.ts'
import { chanceAt } from './curve.ts'
import { painOf } from './decision.ts'
import { isCounted, teamRunways, type Runway } from './runway.ts'
import type { Series } from './series.ts'
import type { Lineups, Role } from './types.ts'

/** A champion that this rival role would lose if it left the game. */
export interface Squeeze {
  championId: string
  /** Every rival role with one option fewer. More than one is rare. */
  takes: Role[]
  /** Our roles with one option fewer. */
  costs: Role[]
}

export interface SqueezedRunway {
  runway: Runway
  /** Chance of a comfort pick now, and with one option fewer. Null when only the coach's list counts. */
  now: Chance | null
  without: Chance | null
  squeezes: Squeeze[]
}

export interface SqueezeReport {
  /** From the shortest record to the longest. */
  runways: SqueezedRunway[]
  /** Runways that only the list of the coach lights, apart: a list is not compared with a record. */
  lists: SqueezedRunway[]
  /** Not enough games on record, and no list of the coach: their number of options says nothing. */
  unknown: Runway[]
  /** Already picked in this game. */
  decided: Runway[]
  /** The same on our side: what a champion would cost them is not known. */
  costUnknown: Runway[]
}

/**
 * What each rival runway loses in a game if a champion leaves it, and what that costs us. It counts
 * with the series as it is and says nothing about winning.
 */
export function squeezeOf(
  series: Series,
  lineups: Lineups,
  game: number,
  curve: readonly CurveRange[],
): SqueezeReport {
  const theirs = teamRunways(series, game, 'them', lineups)
  const decided = theirs.filter((view) => view.picked !== null && view.pickedBefore === null)
  const open = theirs.filter((view) => !decided.includes(view))
  const measured = open
    .filter(isCounted)
    .toSorted((a, b) => a.recorded.left - b.recorded.left)
    .map((runway): SqueezedRunway => {
      const squeezes = runway.lights
        .filter((light) => light.state.kind === 'available')
        .map(({ championId }) => {
          const { losses } = painOf(series, lineups, game, championId, curve)
          return {
            championId,
            takes: losses.them.map((loss) => loss.runway.starter.role),
            costs: losses.us.map((loss) => loss.runway.starter.role),
          }
        })
        // The sort keeps the order of the lights, by recent use, between equals.
        .toSorted((a, b) => a.costs.length - b.costs.length)
      const { left } = runway.recorded
      const known = runway.record === 'known'
      return {
        runway,
        now: known ? chanceAt(curve, left) : null,
        without: known && left > 0 ? chanceAt(curve, left - 1) : null,
        squeezes,
      }
    })
  return {
    runways: measured.filter(({ runway }) => runway.record === 'known'),
    lists: measured.filter(({ runway }) => runway.record !== 'known'),
    unknown: open.filter((view) => !isCounted(view)),
    decided,
    costUnknown: teamRunways(series, game, 'us', lineups).filter(
      (view) => !isCounted(view) && view.picked === null,
    ),
  }
}

/** Champions that cost us the same roles, together. It keeps their order: the free ones first. */
export function costGroups(squeezes: Squeeze[]): { costs: Role[]; squeezes: Squeeze[] }[] {
  const groups = new Map<string, { costs: Role[]; squeezes: Squeeze[] }>()
  for (const squeeze of squeezes) {
    const key = squeeze.costs.join()
    const group = groups.get(key) ?? { costs: squeeze.costs, squeezes: [] }
    group.squeezes.push(squeeze)
    groups.set(key, group)
  }
  return [...groups.values()]
}
