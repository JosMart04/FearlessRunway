import type { CurveRange } from '../engine/curve.ts'
import { ROLES, type RecordLight, type Role, type Team } from '../engine/types.ts'

/** Contents of planner.json, written by `ingest/export.py`. */
export interface Planner {
  schema: 1
  referenceDate: string
  windowDays: number
  comfortGames: number
  minimumGames: number
  leagues: string[]
  champions: { id: string; name: string }[]
  curve: CurveRange[]
  baselines: Record<Role, { players: number; medianLights: number | null }>
  teams: Team<RecordLight>[]
}

export type PlayedGame = [day: string, event: string, game: number]

/** Games behind each light: player, champion, then day, event and game number. */
export type Evidence = Record<string, Record<string, PlayedGame[]>>

/** Enough to know the file is ours and complete, not to check every value. */
export function isPlanner(value: unknown): value is Planner {
  const planner = value as Partial<Planner> | null
  return (
    planner?.schema === 1 &&
    Array.isArray(planner.champions) &&
    Array.isArray(planner.curve) &&
    typeof planner.baselines === 'object' &&
    Array.isArray(planner.teams) &&
    planner.teams.length >= 2 &&
    planner.teams.every((team) =>
      ROLES.every((role) => team.starters?.some((starter) => starter.role === role)),
    )
  )
}
