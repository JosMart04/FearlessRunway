import { hasList, teamRunways, type Runway } from './runway.ts'
import type { Series } from './series.ts'
import { SIDES, type Lineups } from './types.ts'

/** The one thing the screen says first. */
export type Headline =
  | { kind: 'critical' | 'low'; runway: Runway; game: number }
  | ({ kind: 'shortest' } & Comparison)
  | { kind: 'no-data' }

/** The shortest runway of a team, and what the comparison leaves out. */
export interface Comparison {
  runway: Runway
  /**
   * What was compared. A coach's list is not a record, so with any change of theirs only the record
   * is; and few games are not enough of one. In both cases the headline has to say so.
   */
  basis: 'every-number' | 'record' | 'enough-games'
  /** Runways whose number on the screen would seem to deny the headline. */
  others: Runway[]
}

/** Compares records with records. Null when no runway has enough games. */
export function shortestOf(views: Runway[]): Comparison | null {
  const [runway] = views
    .filter((view) => view.record === 'known')
    .toSorted((a, b) => a.recorded.options - b.recorded.options)
  if (!runway) return null
  const others = views.filter((view) => {
    if (view === runway || view.starter.lights.length === 0) return false
    const isList = view.record !== 'known' && hasList(view.starter)
    if (isList) return true
    return (view.edited || view.record !== 'known') && view.options <= runway.options
  })
  const changed = views.some((view) => view.edited)
  return { runway, basis: changed ? 'record' : others.length > 0 ? 'enough-games' : 'every-number', others }
}

/**
 * First alert of the series, ours before theirs. Without alerts, our shortest known runway: a list of
 * the coach is not compared with records. `quiet` leaves out the runway that is being written.
 */
export function headline(
  series: Series,
  lineups: Lineups,
  quiet: (view: Runway) => boolean = () => false,
): Headline {
  for (const level of ['critical', 'low'] as const) {
    for (const side of SIDES) {
      for (let game = 0; game < series.games.length; game++) {
        const [worst] = teamRunways(series, game, side, lineups)
          .filter((view) => view.level === level && !quiet(view))
          .sort((a, b) => a.options - b.options)
        if (worst) return { kind: level, runway: worst, game }
      }
    }
  }
  const shortest = shortestOf(teamRunways(series, 0, 'us', lineups))
  return shortest ? { kind: 'shortest', ...shortest } : { kind: 'no-data' }
}
