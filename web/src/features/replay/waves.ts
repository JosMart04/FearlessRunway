import type { Runway } from '../../engine/runway.ts'
import { SIDES, type Side } from '../../engine/types.ts'
import type { GameViews } from '../runway/wave.ts'

/** What one lane looked like before its last change. */
export interface LaneWave {
  id: number
  runway: Runway
  games: Runway[]
  delay: number
}

/** The last change of each lane. A turn never cuts the light that is going out in another lane. */
export type Waves = ReadonlyMap<string, LaneWave>

export const laneKey = (side: Side, index: number) => `${side}-${index}`

const looksOf = ({ options, picked, lights }: Runway) =>
  `${options} ${picked} ${lights.map(({ state }) => state.kind).join()}`

/** The waves after a turn: a new one in each lane that it changed, and the others as they were. */
export function wavesAfter(
  waves: Waves,
  id: number,
  game: number,
  before: GameViews[],
  after: GameViews[],
): Waves {
  const next = new Map(waves)
  for (const side of SIDES) {
    after[game]![side].forEach((_, index) => {
      const games = before.map((view) => view[side][index]!)
      const changed = after.some((view, at) => looksOf(view[side][index]!) !== looksOf(games[at]!))
      if (changed) next.set(laneKey(side, index), { id, runway: games[game]!, games, delay: 0 })
    })
  }
  return next
}
