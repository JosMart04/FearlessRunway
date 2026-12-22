import { START, type Moment, type Speed } from '../../engine/replay.ts'

/** Where a replay was left. It lives above the screens, like the plan, and never touches it. */
export interface Place {
  /** Position of the series in the list. */
  series: number
  moment: Moment
  /** After the last pick: the whole series in one table. */
  recap: boolean
  speed: Speed
}

export const FIRST_PLACE: Place = { series: 0, moment: START, recap: false, speed: 1 }
