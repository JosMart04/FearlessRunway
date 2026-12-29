import { hasList, isCounted, isStillUnknown, runway, teamRunways, type Runway } from './runway.ts'
import type { Series } from './series.ts'
import { SIDES, type Lineups, type Role, type Side, type Starter } from './types.ts'

/** The one thing the screen says first. */
export type Headline = (
  | { kind: 'critical' | 'low'; runway: Runway; game: number }
  | ({ kind: 'shortest' } & Comparison)
  | { kind: 'no-data' }
) & {
  /** Our runways that nothing lights, or only what is to practice: nothing to compare, and they have to be named. */
  unknown: Runway[]
}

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
  /** The one of the team with the most games, when the shortest has far fewer behind it. */
  larger: Runway | null
}

/** With this share of the games of another player, or less, a pool is expected to look shorter. */
const FAR_FEWER = 2 / 3

/** Compares records with records. Null when no runway has enough games. */
export function shortestOf(views: Runway[]): Comparison | null {
  const [runway] = views
    .filter((view) => view.record === 'known')
    .toSorted((a, b) => a.recorded.options - b.recorded.options)
  if (!runway) return null
  const others = views.filter((view) => {
    if (view === runway || view.starter.lights.length === 0 || isStillUnknown(view)) return false
    const isList = view.record !== 'known' && hasList(view.starter)
    if (isList) return true
    return (view.edited || view.record !== 'known') && view.options <= runway.options
  })
  const changed = views.some((view) => view.edited && !isStillUnknown(view))
  const [most] = views
    .filter((view) => view.record === 'known')
    .toSorted((a, b) => b.starter.windowGames - a.starter.windowGames)
  const isFar = runway.starter.windowGames <= FAR_FEWER * most!.starter.windowGames
  return {
    runway,
    basis: changed ? 'record' : others.length > 0 ? 'enough-games' : 'every-number',
    others,
    larger: isFar && !runway.edited && !most!.edited ? most! : null,
  }
}

/** First alert of one player: critical before low, like the headline. Null without any. */
export function alertOf(series: Series, starter: Starter, side: Side): { runway: Runway; game: number } | null {
  const views = series.games.map((_, game) => runway(series, game, side, starter))
  for (const level of ['critical', 'low'] as const) {
    const game = views.findIndex((view) => view.level === level)
    if (game >= 0) return { runway: views[game]!, game }
  }
  return null
}

/**
 * The role of ours to look at game by game: the one of our first alert or, without any, our shortest known runway. The
 * alerts of the opponent are not ours to solve. With nobody known, the first one that there is.
 */
export function roleToSee(series: Series, lineups: Lineups, quiet: (view: Runway) => boolean = () => false): { role: Role; hasAlert: boolean } {
  for (const level of ['critical', 'low'] as const) {
    for (let game = 0; game < series.games.length; game++) {
      const [worst] = teamRunways(series, game, 'us', lineups)
        .filter((view) => view.level === level && !quiet(view))
        .sort((a, b) => a.options - b.options)
      if (worst) return { role: worst.starter.role, hasAlert: true }
    }
  }
  const ours = teamRunways(series, 0, 'us', lineups)
  const { starter } = shortestOf(ours)?.runway ?? ours.find((view) => view.starter.lights.length > 0) ?? ours[0]!
  return { role: starter.role, hasAlert: false }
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
  const ours = teamRunways(series, 0, 'us', lineups)
  const unknown = ours.filter((view) => (!isCounted(view) && view.starter.lights.length === 0) || isStillUnknown(view))
  for (const level of ['critical', 'low'] as const) {
    for (const side of SIDES) {
      for (let game = 0; game < series.games.length; game++) {
        const [worst] = teamRunways(series, game, side, lineups)
          .filter((view) => view.level === level && !quiet(view))
          .sort((a, b) => a.options - b.options)
        if (worst) return { kind: level, runway: worst, game, unknown }
      }
    }
  }
  const shortest = shortestOf(ours)
  return shortest ? { kind: 'shortest', ...shortest, unknown } : { kind: 'no-data', unknown }
}
