import { TURNS } from './draft.ts'
import { conflicts, countPlaced } from './editing.ts'
import type { Level, Runway } from './runway.ts'
import type { Series } from './series.ts'
import { SIDES, type ActionKind, type Side, type Starter } from './types.ts'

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

/** A pick or a ban of one of the plans that an earlier game of that same plan makes impossible. */
export interface Broken {
  plan: 'a' | 'b'
  kind: ActionKind
  game: number
  championId: string
  /** Game where the champion is played first. */
  playedIn: number
}

/** What cannot be played as it is written, in each plan. It says nothing of which plan is better. */
export const brokenOf = (a: Series, b: Series): Broken[] =>
  Object.entries({ a, b }).flatMap(([plan, series]) =>
    conflicts(series).map(({ slot, ...conflict }) => ({
      plan: plan as Broken['plan'],
      kind: TURNS[slot]!.kind,
      ...conflict,
    })),
  )

export interface Completeness {
  placed: Record<'a' | 'b', Record<ActionKind, number>>
  /**
   * What keeps the numbers of both plans from being compared, or null when nothing does. A pick takes
   * options from every later game and a ban from its own, so the emptier plan always seems better.
   */
  uneven:
    | { by: ActionKind; fewer: 'a' | 'b' }
    /** As many picks and bans in all, in other games. */
    | { by: 'games' }
    | null
}

export function completenessOf(a: Series, b: Series): Completeness {
  const placed = { a: countPlaced(a.games), b: countPlaced(b.games) }
  const by = (['pick', 'ban'] as const).find((kind) => placed.a[kind] !== placed.b[kind])
  if (by) return { placed, uneven: { by, fewer: placed.a[by] < placed.b[by] ? 'a' : 'b' } }
  const elsewhere = a.games.some((game, index) => {
    const [one, other] = [countPlaced([game]), countPlaced([b.games[index]!])]
    return one.pick !== other.pick || one.ban !== other.ban
  })
  return { placed, uneven: elsewhere ? { by: 'games' } : null }
}
