import type { CurveRange } from '../engine/curve.ts'
import type { Format } from '../engine/series.ts'
import type { RecordLight, Role, Side, Team } from '../engine/types.ts'
import type { Evidence, PlayedGame, Planner, SpentGames } from './planner.ts'

/** One turn of a real draft. A ban has no role. */
export type PlayedTurn = [championId: string, role: Role | null]

export interface PlayedDraft {
  firstPick: Side
  winner: Side
  /** The 20 turns, in order. */
  turns: PlayedTurn[]
}

/** What the rule of Look ahead knew the night before: only games of earlier days. */
export interface NightBefore extends SpentGames {
  /** Of the comfort picks of the ten players, and no other. */
  champions: [championId: string, picks: number, open: number][]
}

/** A real series with the pools, the curve and the medians of the day it started. */
export interface Replay {
  day: string
  event: string
  stage: string | null
  format: Format
  leagues: string[]
  curve: CurveRange[]
  baselines: Planner['baselines']
  /** Ours first. */
  teams: [Team<RecordLight>, Team<RecordLight>]
  games: PlayedDraft[]
  /** Position of each team in the lineups of the planner, ours first. Null for a team that is not there. */
  lineups: [number | null, number | null]
  nightBefore: NightBefore
  /** It is one of the series behind `Replays.fiveGames`. */
  inFiveGames: boolean
}

/** Comfort picks from Game 1 to 5 in the series that got there, over everything in the data. */
export interface FiveGames {
  series: number
  /** Games before the series that a player needs to count. */
  minimumGames: number
  /** The same number in each game. */
  picks: number
  comfort: number[]
  /** First and last day of the data. */
  days: [string, string]
}

/** Contents of replay.json, written by `ingest/replay.py`. */
export interface Replays {
  schema: 1
  fiveGames: FiveGames
  series: Replay[]
}

/** The games behind the lights of each series, in the same order. */
export type ReplayEvidence = Evidence[]

export function isReplays(value: unknown): value is Replays {
  const file = value as Partial<Replays> | null
  return (
    file?.schema === 1 &&
    Array.isArray(file.fiveGames?.comfort) &&
    Array.isArray(file.series) &&
    file.series.length > 0 &&
    file.series.every(
      (one) =>
        one.teams?.length === 2 &&
        one.teams.every((team) => team.starters?.length === 5) &&
        Array.isArray(one.curve) &&
        Array.isArray(one.games) &&
        one.games.every((game) => game.turns?.length === 20) &&
        one.lineups?.length === 2 &&
        Array.isArray(one.nightBefore?.champions),
    )
  )
}

export type { PlayedGame }
