import type { Scout, TeamReport } from '../../data/scout.ts'
import { otherSide, type Lineups, type Side, type Team } from '../../engine/types.ts'

/** The team that a report is about, and the one that reads it. */
export interface Subject {
  side: Side
  team: TeamReport
  /** Position of that team in the planner. */
  teamIndex: number
  reader: Team
  /** Position of the reader in the planner. */
  readerIndex: number
}

/** A player that the coach put there does not inherit what the report says of the one before. */
const withLineup = (team: TeamReport, lineup: Team): TeamReport =>
  lineup.starters.some((starter) => starter.changed)
    ? {
        ...team,
        starters: team.starters.map((report, index) =>
          lineup.starters[index]!.changed ? { stays: false, games: 0, record: null } : report,
        ),
      }
    : team

export const subjectOf = (
  side: Side,
  scout: Scout,
  lineups: Lineups,
  teams: Record<Side, number>,
): Subject => {
  const other = otherSide(side)
  return {
    side,
    team: withLineup(scout.teams[teams[side]]!, lineups[side]),
    teamIndex: teams[side],
    reader: lineups[other],
    readerIndex: teams[other],
  }
}
