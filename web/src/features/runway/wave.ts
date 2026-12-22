import type { Runway } from '../../engine/runway.ts'
import type { Role, Side } from '../../engine/types.ts'

export type GameViews = Record<Side, Runway[]>

/** What the last action changed, kept while the lights go from one state to the other. */
export interface Wave {
  id: number
  /** Every runway of every game before the action. */
  before: GameViews[]
  /** Runway where it started. */
  origin: { side: Side; role: Role } | null
}

/** Between one lane and the next, and between one game and the next. */
export const STEP = 0.06
/** Everything has settled by then, in milliseconds. */
export const WAVE_LENGTH = 1500
