import type { CurveRange } from '../engine/curve.ts'
import type { ProPicks } from '../engine/decision.ts'
import { ROLES, type RecordLight, type Role, type Team } from '../engine/types.ts'

/** One season of a league, with its first and last day. */
export interface CoveredLeague {
  league: string
  season: number
  series: number
  games: number
  first: string
  last: string
}

/** What the data has, and what somebody could expect to find there and is not. */
export interface Coverage {
  /** First and last day with a game. */
  days: [string, string]
  leagues: CoveredLeague[]
  /** With their article: "the LPL". The export drops each one as soon as the data has it. */
  missing: string[]
}

/** The last games before a day, to say how often each champion is spent. */
export interface SpentGames {
  games: number
  /** First and last day of those games. */
  days: [string, string]
  /** With fewer open games than this, a champion goes with the average of all of them. */
  minimumOpen: number
  /** Picks and open games of every champion together. It never goes on the screen. */
  everybody: [picks: number, open: number]
}

/** Mean distance, in hundredths of a comfort pick, between what Look ahead says and what was left. */
export interface Measured {
  season: string
  series: number
  /** The rule with the games of until the day before, and with `freshDays` without games. */
  eve: number
  fresh: number
  /** One spent a game, with the games of until the day before. */
  eveOneAGame: number
  /** With many days without games: one spent a game, and the rule. */
  old: { days: number; oneAGame: number; rule: number }
}

export interface LookAhead extends SpentGames {
  /** Days from the last game to the day of the plan. Null without games. */
  age: number | null
  /** Until this age Look ahead uses the rule. From there on, one spent a game. */
  freshDays: number
  measured: Measured | null
}

export interface PlannerChampion extends ProPicks {
  id: string
  name: string
  /** Picks, and games where it was still open. Missing where it may not be known, as in a replay. */
  spent?: [picks: number, open: number]
  /** The same picks by role. */
  spentAs?: number[]
}

/** What is usual in a role: how many comfort picks and, on their own, how many games in the year. */
export interface Baseline {
  players: number
  medianLights: number | null
  /** Missing in a replay, which says nothing of it. */
  medianGames?: number | null
}

/** Contents of planner.json, written by `ingest/export.py`. */
export interface Planner {
  schema: 1
  referenceDate: string
  windowDays: number
  comfortGames: number
  minimumGames: number
  leagues: string[]
  champions: PlannerChampion[]
  /** Missing in a replay: none of it was known that day. */
  lookAhead?: LookAhead
  curve: CurveRange[]
  baselines: Record<Role, Baseline>
  coverage: Coverage
  teams: Team<RecordLight>[]
}

export type PlayedGame = [day: string, event: string, game: number]

/** Games behind each light: player, champion, then day, event and game number. */
export type Evidence = Record<string, Record<string, PlayedGame[]>>

/** Every game of one player that is here, by champion and newest first. */
export interface OwnGames {
  games: Record<string, PlayedGame[]>
  /** Only of the players of the lineups. Of anybody else, only the games of their comfort picks are here. */
  isWhole: boolean
}

/** The IDs of everybody in the lineups. A player without games has none. */
export const startersOf = ({ teams }: Pick<Planner, 'teams'>): Set<string> =>
  new Set(teams.flatMap(({ starters }) => starters.flatMap(({ playerId }) => playerId ?? [])))

/** Enough to know the file is ours and complete, not to check every value. */
export function isPlanner(value: unknown): value is Planner {
  const planner = value as Partial<Planner> | null
  return (
    planner?.schema === 1 &&
    Array.isArray(planner.champions) &&
    Array.isArray(planner.curve) &&
    planner.lookAhead?.everybody?.length === 2 &&
    ROLES.every((role) => planner.baselines?.[role]?.medianGames !== undefined) &&
    planner.coverage?.days?.length === 2 &&
    Array.isArray(planner.coverage.leagues) &&
    Array.isArray(planner.coverage.missing) &&
    Array.isArray(planner.teams) &&
    planner.teams.length >= 2 &&
    planner.teams.every((team) =>
      ROLES.every((role) => team.starters?.some((starter) => starter.role === role)),
    )
  )
}
