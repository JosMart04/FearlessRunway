import type { Role } from '../engine/types.ts'

/** How many times something happened, out of the games or picks where it could. */
export type Count = [times: number, total: number]

/** One game of a team. The opponent is a position in `Scout.opponents`. */
export type GameRow = [
  day: string,
  opponent: number,
  game: number,
  won: boolean,
  series: number,
  comfort: number,
  picks: number,
  firstPick: Role | null,
  lastPick: Role | null,
]

/** One game of the league, whoever played it. The teams are positions in `Scout.opponents`. */
export type SelectionRow = [
  day: string,
  blue: number,
  red: number,
  game: number,
  blueWon: boolean,
  /** Blue side had the first pick of the draft. */
  blueFirst: boolean,
  series: number,
]

/** The games behind a rate, by position in `TeamReport.games`, and the league next to it. */
export interface Counted {
  seen: number[]
  rest: number[]
  league: Count
}

export type PatternKind =
  | 'side'
  | 'order'
  | 'first_pick'
  | 'last_pick'
  | 'ban'
  | 'ban_role'
  | 'objective'

export interface Pattern {
  kind: PatternKind
  /** A side, an order, a role, an objective or the ID of a champion. */
  subject: string
}

export interface Tendency extends Pattern, Counted {
  /** Null for a ban that misses the rule only because one half was not above the league. */
  strength: 'strong' | 'lean' | null
  /** The team did it clearly more, or less, in the second half of its season. */
  change: 'up' | 'down' | null
  leagueHalves: [Count, Count]
  /** 95% interval, in whole percentages. */
  interval: [number, number]
}

export type ObjectiveName = 'dragon' | 'void_grub' | 'rift_herald'

export interface Objective extends Counted {
  objective: ObjectiveName
  averageMinute: number | null
  leagueAverageMinute: number | null
}

/** Game 1, Game 2 and Games 3 to 5. Of the team, only what its games cannot tell. */
export interface LeagueStage {
  champions: number | null
  leagueChampions: number | null
  leagueTeams: number
  leagueComfort: Count
  /** Only in the series that reached Game 3. */
  leagueReached: Count
  leagueFirstPick: number[]
  leagueLastPick: number[]
}

/** The last 365 days of a player on any team, next to the others of the role. */
export interface PlayerRecord {
  role: Role
  comfort: Count[]
  roleComfort: Count[]
}

export interface TeamReport {
  name: string
  /** Oldest first. The first `firstHalf` of them are the first half of the season. */
  games: GameRow[]
  firstHalf: number
  strong: { passed: number; byChance: number }
  lean: { passed: number; byChance: number }
  tendencies: Tendency[]
  /** Bans clearly over the league. The screen shows the ones on a light of the reader. */
  bans: Tendency[]
  /** Every pattern that was 20 points or more apart between both halves, whatever its label. */
  changes: Tendency[]
  /** How many of those a team that only followed the league would show. */
  changesByChance: number
  /** Out of how many: the ones with enough games in both halves to be compared, and with the league. */
  changesCompared: number
  objectives: Objective[]
  stages: LeagueStage[]
  /** In the order of the roles, like the lineup. */
  starters: { stays: boolean; games: number; record: PlayerRecord | null }[]
  /** Control Wards, and the square of the map that stands out most over the league, if any does. */
  vision: {
    wards: number
    games: number
    square: number | null
    seen: number | null
    league: Count | null
  } | null
}

/** Contents of scout.json, written by `ingest/scout_report.py`. */
export interface Scout {
  schema: 1
  league: string
  patterns: number
  rule: {
    games: number
    times: number
    points: number
    changePoints: number
    changeGames: number
    championGames: number
  }
  /** `lineup` is the position of its 2027 team in the planner, if it has one. */
  opponents: { name: string; lineup: number | null }[]
  /** Every game of the league once, oldest first. */
  selection: SelectionRow[]
  /** The same teams as the planner, in the same order. */
  teams: TeamReport[]
}

/** Enough to know the file is ours, complete and of the same teams. */
export function isScout(value: unknown, teams: string[]): value is Scout {
  const scout = value as Partial<Scout> | null
  return (
    scout?.schema === 1 &&
    Array.isArray(scout.opponents) &&
    Array.isArray(scout.selection) &&
    Array.isArray(scout.teams) &&
    scout.teams.length === teams.length &&
    scout.teams.every(
      (team, index) =>
        team.name === teams[index] &&
        Array.isArray(team.games) &&
        Array.isArray(team.tendencies) &&
        Array.isArray(team.bans) &&
        Array.isArray(team.changes) &&
        Array.isArray(team.objectives) &&
        team.starters?.length === 5 &&
        team.stages?.length === (team.games.length > 0 ? 3 : 0),
    )
  )
}
