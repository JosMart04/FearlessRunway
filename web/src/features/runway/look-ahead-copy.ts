import type { Planner, SpentGames } from '../../data/planner.ts'
import {
  countedIn,
  goneBy,
  orderOf,
  poolSpending,
  rateOf,
  referenceOf,
  shareOf,
  type Ahead,
  type Method,
  type SpentCount,
} from '../../engine/lookahead.ts'
import type { Starter } from '../../engine/types.ts'
import { isFresh } from '../../ui/coverage.ts'
import { date, number, percent, plural, ROLE_NAMES } from '../../ui/format.ts'

/**
 * What Look ahead says, in words. "Usually" is only for the rule, which counts what pros did in the last
 * games. The subtraction is "about": it is no habit of anybody.
 */

const list = new Intl.ListFormat('en-US')

export const WORD: Record<Method, string> = { rule: 'usually', 'one-a-game': 'about', said: 'said' }

/** "about 8", next to the real number. */
export const aheadCopy = ({ method, left, there }: Ahead): string =>
  `${WORD[method]} ${number(left)}${there === undefined ? '' : `, left ${number(there)}`}`

/** A light for screen readers, only where the rule speaks of that champion. */
export const chanceNote = (chance: number, game: number): string =>
  `still open about ${percent(chance)} of the time by Game ${game + 1}`

/** Two decimals: with one, 0.77 and 0.85 would be the same. */
const off = (hundredths: number) => (hundredths / 100).toFixed(2)

/** How far it was from what happened. Null where nobody has measured it. */
export function errorCopy({ lookAhead }: Pick<Planner, 'lookAhead'>): string | null {
  if (!lookAhead?.measured) return null
  const { freshDays, measured } = lookAhead
  const where = (days: number) => `Tested on ${plural(measured.series, 'series', 'series')} of the ${measured.season} with ${days} days without games`
  return isFresh(lookAhead)
    ? `${where(freshDays)}: off by ${off(measured.fresh)} comfort picks on average.`
    : `${where(measured.old.days)}: off by ${off(measured.old.oneAGame)} comfort picks on average. Counting champion by champion, by ${off(measured.old.rule)}.`
}

/** "About 6 comfort picks in Game 2, 5 in Game 3 and 4 in Game 4." */
export function gamesAheadCopy(ahead: readonly (Ahead | null)[]): string | null {
  const [first, ...rest] = ahead.flatMap((one, game) => (one ? [{ one, game }] : []))
  if (!first) return null
  const start = `${aheadCopy(first.one)} ${first.one.left === 1 ? 'comfort pick' : 'comfort picks'} in Game ${first.game + 1}`
  const said = list.format([start, ...rest.map(({ one, game }) => `${number(one.left)} in Game ${game + 1}`)])
  return `${said[0]!.toUpperCase()}${said.slice(1)}.`
}

const span = ({ games, days: [first, last] }: SpentGames) =>
  `the last ${games} pro games, ${date(first)} to ${date(last)}`

const outOf = (count: SpentCount) => `${number(count[0])} of ${number(count[1])}`

/** What pros did with a champion while it was still open. A record, whatever the age of the data. */
export function pickedCopy(planner: Planner, championId: string): string | null {
  const { lookAhead } = planner
  if (!lookAhead) return null
  const { count } = countedIn({ ...lookAhead, ...planner }).spentOf(championId)
  if (count[1] === 0) return null
  return `Picked in ${number(count[0])} of the ${number(count[1])} games where it was still open (${percent(shareOf(count))}), in ${span(lookAhead)}.`
}

/** The same of a whole pool: the only thing that one champion is compared with. */
export function poolCopy(planner: Planner, { lights, player, role }: Starter): string | null {
  const { lookAhead } = planner
  if (!lookAhead || lights.length === 0) return null
  const pool = lights.map(({ championId }) => championId)
  const count = poolSpending(countedIn({ ...lookAhead, ...planner }), pool)
  if (count[1] === 0) return null
  return `The pool of ${player ?? ROLE_NAMES[role]}: ${percent(shareOf(count))}, ${outOf(count)}.`
}

/** From which game a champion is usually spent. Only while the data is recent enough to say it. */
export function goneCopy(planner: Planner, championId: string, games: number): string | null {
  const reference = referenceOf(planner)
  return reference && goneText(goneBy(rateOf(reference, championId), games), games)
}

export const goneText = (game: number | null, games: number): string =>
  game === null ? `Usually still there in Game ${games}.` : `Usually gone by Game ${game + 1}, whoever picks it.`

/** Said of a champion with old data, where the count is only a record. */
function oldCopy({ lookAhead }: Planner): string | null {
  const days = lookAhead?.measured?.old.days
  return days ? `In the test with ${days} days without games, this count did not tell which champion goes first.` : null
}

export const EARLIER = 'Usually gone earlier'

/** Which ones go before and after the rest of the pool, with their counts. Empty with old data. */
export function orderCopy(planner: Planner, { lights }: Starter, nameOf: (id: string) => string) {
  const reference = referenceOf(planner)
  if (!reference) return []
  const order = orderOf(reference, lights.map(({ championId }) => championId))
  const say = (some: string[]) =>
    some.map((championId) => `${nameOf(championId)} ${outOf(reference.spentOf(championId).count)}`).join(', ')
  return [
    { title: EARLIER, text: say(order.earlier) },
    { title: 'Usually still there later', text: say(order.later) },
  ].filter(({ text }) => text !== '')
}

/** Everything that the panel of a champion says of how early it goes. */
export function spendingCopy(
  planner: Planner,
  championId: string,
  owner: Starter | null,
  games: number,
): { text: string; isMain: boolean }[] {
  const picked = pickedCopy(planner, championId)
  if (!picked) return []
  const gone = goneCopy(planner, championId, games)
  const pool = owner && poolCopy(planner, owner)
  const old = gone ? null : oldCopy(planner)
  return [
    ...(gone ? [{ text: gone, isMain: true }] : []),
    { text: picked, isMain: false },
    ...(pool ? [{ text: pool, isMain: false }] : []),
    ...(old ? [{ text: old, isMain: false }] : []),
  ]
}
