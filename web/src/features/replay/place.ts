import { START, type Moment, type Speed } from '../../engine/replay.ts'
import type { Work } from '../session/saved.ts'

/** Where a replay was left. It lives above the screens, like the plan, and never touches it. */
export interface Place {
  /** Position of the series in the list. */
  series: number
  moment: Moment
  /** After the last pick: the whole series in one table. */
  recap: boolean
  speed: Speed
  /** The series being tried again from one turn, apart from the plan. Null while only looking. */
  practice: Practice | null
}

export interface Practice {
  game: number
  /** The turn that waits for another champion. */
  slot: number
  work: Work
}

export const FIRST_PLACE: Place = { series: 0, moment: START, recap: false, speed: 1, practice: null }
