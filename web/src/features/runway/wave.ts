import { teamRunways, type Runway } from '../../engine/runway.ts'
import type { Series } from '../../engine/series.ts'
import type { Lineups, Role, Side } from '../../engine/types.ts'
import type { Plan } from './plan.ts'
import type { NameOfPick } from './real-copy.ts'

export type GameViews = Record<Side, Runway[]>

/** Every runway of every game: views[game][side][lane]. */
export const allRunways = (series: Series, lineups: Lineups): GameViews[] =>
  series.games.map((_, game) => ({
    us: teamRunways(series, game, 'us', lineups),
    them: teamRunways(series, game, 'them', lineups),
  }))

/** What the last action changed, kept while the lights go from one state to the other. */
export interface Wave {
  id: number
  /** Every runway of every game before the action, and the teams they belong to. */
  before: GameViews[]
  teams: Plan['teams']
  /** Runway where it started. */
  origin: { side: Side; role: Role } | null
  /** What the view of one role needs of the plan before, which is not the end of each game but the turns of it. */
  plan?: Before
}

export interface Before {
  series: Series
  example: Series | null
  lineups: Lineups
  who: NameOfPick
  pace: Pace
}

/**
 * The wave to show, if any. Other teams or another number of games are a different picture, not
 * lights that change. Undo and redo can bring either of them.
 */
export const waveOn = (wave: Wave | null, { teams, series }: Plan): Wave | null =>
  wave?.teams === teams && wave.before.length === series.games.length ? wave : null

/** Between one lane and the next, and between one game and the next. */
export const STEP = 0.06
/** Everything has settled by then, in milliseconds. */
export const WAVE_LENGTH = 1500

/**
 * How the lights change in the view of one role. By lanes, the wave of always goes through the games. By rows, a whole
 * series is loaded and each game has its moment: slow enough to be read one by one, and settled by the end of the wave.
 */
export type Pace = 'lanes' | 'rows'
const ROW = 0.24

/** Seconds until the row of a game starts to change. */
export const rowDelay = (pace: Pace, game: number): number => game * (pace === 'rows' ? ROW : STEP)
