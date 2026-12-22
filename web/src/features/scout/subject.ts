import type { Scout, TeamReport } from '../../data/scout.ts'
import { otherSide, type Lineups, type Side, type Team } from '../../engine/types.ts'

/** The team that a report is about, and the one that reads it. */
export interface Subject {
  side: Side
  team: TeamReport
  reader: Team
  /** Position of the reader in the planner. */
  readerIndex: number
}

export const subjectOf = (
  side: Side,
  scout: Scout,
  lineups: Lineups,
  teams: Record<Side, number>,
): Subject => {
  const other = otherSide(side)
  return { side, team: scout.teams[teams[side]]!, reader: lineups[other], readerIndex: teams[other] }
}
