import type { OwnGames, PlayedGame } from '../data/planner.ts'
import { recordOf } from './runway.ts'
import type { Starter } from './types.ts'

/**
 * Champions that a player used before the year that comfort picks count, and that no pool shows now. They count for
 * nothing until the staff says that the player still has them. The rule is in the methodology, with its date.
 */
export interface Unlit {
  championId: string
  /** Games from before that year, and in it, newest first. */
  before: PlayedGame[]
  since: PlayedGame[]
}

/** Games that make a comfort pick, in that year or before it. */
const COMFORT = 2

interface Source {
  starter: Starter
  /** Every game of the player that is here, by champion. */
  games: OwnGames['games']
  /** The first day that counts for a comfort pick. */
  firstDay: string
  nameOf: (championId: string) => string
}

/** What the record says of the pool, whatever the coach has written. */
const recorded = ({ lights, removed = [] }: Starter) =>
  new Set([...lights.filter((light) => !light.added), ...removed].map(({ championId }) => championId))

const newestFirst = (games: PlayedGame[]) => games.toSorted(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))

const split = ({ games, firstDay }: Source) =>
  Object.entries(games).map(
    ([championId, played]): Unlit => ({
      championId,
      before: newestFirst(played.filter(([day]) => day < firstDay)),
      since: newestFirst(played.filter(([day]) => day >= firstDay)),
    }),
  )

/** Of a player in a new role, or without a record, nothing: those games say nothing of this runway. */
const hasRecord = (starter: Starter) => ['known', 'small-sample', 'no-recent-games'].includes(recordOf(starter))

/** More games first, then the most recent of them, then by name. It is an order and not a score. */
export function unlitOf(source: Source): Unlit[] {
  if (!hasRecord(source.starter)) return []
  const pool = recorded(source.starter)
  return split(source)
    .filter(({ championId, before, since }) => !pool.has(championId) && before.length >= COMFORT && since.length < COMFORT)
    .toSorted(
      (a, b) =>
        b.before.length - a.before.length ||
        compare(b.before[0]![0], a.before[0]![0]) ||
        compare(source.nameOf(a.championId), source.nameOf(b.championId)),
    )
}

/** Played once in that year and in neither list: nobody should think that they were not seen. Newest first. */
export function playedOnce(source: Source): string[] {
  if (!hasRecord(source.starter)) return []
  const out = new Set([...recorded(source.starter), ...unlitOf(source).map(({ championId }) => championId)])
  return split(source)
    .filter(({ championId, since }) => since.length === 1 && !out.has(championId))
    .toSorted((a, b) => compare(b.since[0]![0], a.since[0]![0]) || compare(source.nameOf(a.championId), source.nameOf(b.championId)))
    .map(({ championId }) => championId)
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
