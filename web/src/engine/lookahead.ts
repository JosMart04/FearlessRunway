import type { Planner } from '../data/planner.ts'
import { TURNS } from './draft.ts'
import { isStillUnknown, type Runway } from './runway.ts'
import type { GameDraft, Series } from './series.ts'
import { ifSpent } from './spending.ts'
import { ROLES, type Role } from './types.ts'

/**
 * How many comfort picks would be left in the games to come. The rule is the one of `ingest/lookahead.py`,
 * and a test compares both. No alert, headline or real number counts with any of this.
 */

/** Picks, out of the games where it was still open in its series. A ban lasts one game: it stays open. */
export type SpentCount = readonly [picks: number, open: number]

export interface Spent {
  count: SpentCount
  /** The same picks by role, in the order of the roles. */
  as: readonly number[]
}

/** What the last games before a day say of each champion. */
export interface Reference {
  /** With fewer open games than this, the average of every champion speaks for one. */
  minimumOpen: number
  everybody: SpentCount
  spentOf: (championId: string) => Spent
}

/** The champions of the planner, only while its last game is recent enough for the rule. */
export function referenceOf(planner: Pick<Planner, 'lookAhead' | 'champions'>): Reference | null {
  const { lookAhead: known, champions } = planner
  if (!known || known.age === null || known.age > known.freshDays) return null
  return countedIn({ ...known, champions })
}

/** The counts of the planner whatever their age: they are a record, and not what will happen. */
export function countedIn({
  minimumOpen,
  everybody,
  champions,
}: Pick<Reference, 'minimumOpen' | 'everybody'> & Pick<Planner, 'champions'>): Reference {
  const counts = new Map(champions.map(({ id, spent = [0, 0], spentAs = [] }) => [id, { count: spent, as: spentAs }]))
  return { minimumOpen, everybody, spentOf: (id) => counts.get(id) ?? { count: [0, 0], as: [] } }
}

export const shareOf = ([picks, open]: SpentCount) => (open === 0 ? 0 : picks / open)

/** How often a champion is spent in a game where it is still open. */
export function rateOf({ minimumOpen, everybody, spentOf }: Reference, championId: string): number {
  const { count } = spentOf(championId)
  return shareOf(count[1] >= minimumOpen ? count : everybody)
}

/**
 * The part of its spending in one game that the planned slots leave open. Each slot, a team and a role,
 * weighs half of the share of its picks in that role. Without picks, the role is the one of its player.
 */
export function openPart(reference: Reference, championId: string, owner: Role, planned: readonly Role[]): number {
  const counted = reference.spentOf(championId).as
  const total = counted.reduce((sum, picks) => sum + picks, 0)
  const picksAs = (role: Role) => (total === 0 ? Number(role === owner) : (counted[ROLES.indexOf(role)] ?? 0))
  const taken = planned.reduce((sum, role) => sum + picksAs(role), 0)
  return Math.max(0, 1 - taken / (2 * (total || 1)))
}

/** Chance of being still there after some games. Of each one, the roles of its planned slots. */
export function stillOpen(
  reference: Reference,
  championId: string,
  owner: Role,
  games: readonly (readonly Role[])[],
): number {
  const part = games.reduce((sum, planned) => sum + openPart(reference, championId, owner, planned), 0)
  return (1 - rateOf(reference, championId)) ** part
}

/** The first game, from 0, where that chance is under one half without any plan. Null if there is none. */
export function goneBy(rate: number, games: number): number | null {
  for (let game = 1; game < games; game++) {
    if ((1 - rate) ** game < 0.5) return game
  }
  return null
}

/** The roles of the picks that a game has planned, of both teams. */
export const plannedIn = ({ slots }: GameDraft): Role[] =>
  slots.flatMap((placement, slot) => (TURNS[slot]!.kind === 'pick' && placement?.role ? [placement.role] : []))

const PICKS = TURNS.filter(({ kind }) => kind === 'pick').length

/**
 * The picks of the last games when they are recent, and a subtraction when they are not. In a replay, what
 * the rule had said, once there is something real to put next to it.
 */
export type Method = 'rule' | 'one-a-game' | 'said'

/** One runway in one game to come. */
export interface Ahead {
  method: Method
  /** What would be left, in whole numbers. */
  left: number
  /** Of each light that is there in that game, the chance of being still there. Only the rule knows it. */
  chances: ReadonlyMap<string, number>
  /** What was really left before that game. Only of what had been said. */
  there?: number
}

/** Half goes up, like in Python. */
export const whole = (value: number) => Math.floor(value + 0.5)

/**
 * What would be left of a runway in each game. Null where there is nothing to estimate: the first game,
 * a game where the role has its pick, or one with everything before it already planned. Nor where nobody knows
 * what the player takes: what is to practice is not spent game after game.
 */
export function lookAhead(
  reference: Reference | null,
  series: Series,
  games: readonly Runway[],
): (Ahead | null)[] {
  const [first] = games
  if (first && isStillUnknown(first)) return games.map(() => null)
  return reference ? byRule(reference, series, games) : bySubtraction(games)
}

function byRule(reference: Reference, series: Series, games: readonly Runway[]): (Ahead | null)[] {
  const planned = series.games.map(plannedIn)
  return games.map(({ picked, lights, starter }, game) => {
    const before = planned.slice(0, game)
    if (picked !== null || lights.length === 0 || before.every((roles) => roles.length === PICKS)) return null
    const chances = new Map(
      lights
        .filter(({ state }) => state.kind === 'available')
        .map(({ championId }) => [championId, stillOpen(reference, championId, starter.role, before)]),
    )
    return { method: 'rule', left: whole(sum([...chances.values()])), chances }
  })
}

/** One spent a game. It does not know which one, so it says nothing of any light. */
const bySubtraction = (games: readonly Runway[]): (Ahead | null)[] =>
  ifSpent(games).map((left) => (left === null ? null : { method: 'one-a-game', left, chances: new Map() }))

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)

/** How often the champions of a pool are spent, all together: what one of them is compared with. */
export function poolSpending({ spentOf }: Pick<Reference, 'spentOf'>, pool: readonly string[]): SpentCount {
  const counts = pool.map((championId) => spentOf(championId).count)
  return [sum(counts.map(([picks]) => picks)), sum(counts.map(([, open]) => open))]
}

/** On paper and in a panel there is room for three. */
const SAID = 3

export interface Order {
  /** Spent more often than the pool, the most first. */
  earlier: string[]
  /** Spent less often than the pool, the least first. */
  later: string[]
}

/** Which champions of a pool are usually spent before the others. It describes: it is no advice. */
export function orderOf(reference: Reference, pool: readonly string[]): Order {
  const average = shareOf(poolSpending(reference, pool))
  const rated = pool.map((championId) => ({ championId, rate: rateOf(reference, championId) }))
  const pick = (some: typeof rated, from: 1 | -1) =>
    some
      .toSorted((a, b) => from * (a.rate - b.rate))
      .slice(0, SAID)
      .map(({ championId }) => championId)
  return {
    earlier: pick(rated.filter(({ rate }) => rate > average), -1),
    later: pick(rated.filter(({ rate }) => rate < average), 1),
  }
}
