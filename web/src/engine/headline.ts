import { teamRunways, type Runway } from './runway.ts'
import type { Series } from './series.ts'
import { SIDES, type Lineups } from './types.ts'

/** The one thing the screen says first. */
export type Headline =
  | { kind: 'critical' | 'low'; runway: Runway; game: number }
  | { kind: 'shortest'; runway: Runway }
  | { kind: 'no-data' }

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
  const [shortest] = teamRunways(series, 0, 'us', lineups)
    .filter((view) => view.record === 'known')
    .sort((a, b) => a.options - b.options)
  return shortest ? { kind: 'shortest', runway: shortest } : { kind: 'no-data' }
}
