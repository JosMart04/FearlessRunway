import type { Replays } from '../../data/replay.ts'
import type { Side } from '../../engine/types.ts'

/**
 * The first series between the two teams of the plan, whichever of them is ours. By their position in the
 * lineups, which the export finds by ID. Null when they have none here.
 */
export function seriesOfPlan({ series }: Replays, { us, them }: Record<Side, number>): number | null {
  const found = series.findIndex(({ lineups }) => lineups.includes(us) && lineups.includes(them))
  return found < 0 ? null : found
}
