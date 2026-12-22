import type { Level, Runway } from './runway.ts'
import { SIDES, type Side, type Starter } from './types.ts'

type Views = readonly Record<Side, Runway[]>[]

export interface ComparedCell {
  a: number
  b: number
  levels: { a: Level; b: Level }
  different: boolean
}

export interface ComparedRunway {
  side: Side
  starter: Starter
  /** One per game. */
  games: ComparedCell[]
}

export interface Comparison {
  runways: ComparedRunway[]
  /** Numbers that are not the same in both plans, out of all of them. */
  different: number
  total: number
  /** Runways and games with an alert in each plan. */
  alerts: Record<'a' | 'b', Record<'low' | 'critical', number>>
}

/** What each role can choose from in every game of two plans of the same series, with the same players. */
export function comparePlans(a: Views, b: Views): Comparison {
  const runways = SIDES.flatMap((side) =>
    a[0]![side].map(({ starter }, lane) => ({
      side,
      starter,
      games: a.map((view, game): ComparedCell => {
        const [one, other] = [view[side][lane]!, b[game]![side][lane]!]
        return {
          a: one.options,
          b: other.options,
          levels: { a: one.level, b: other.level },
          different: one.options !== other.options,
        }
      }),
    })),
  )
  const cells = runways.flatMap(({ games }) => games)
  const count = (plan: 'a' | 'b') => ({
    low: cells.filter(({ levels }) => levels[plan] === 'low').length,
    critical: cells.filter(({ levels }) => levels[plan] === 'critical').length,
  })
  return {
    runways,
    different: cells.filter(({ different }) => different).length,
    total: cells.length,
    alerts: { a: count('a'), b: count('b') },
  }
}
