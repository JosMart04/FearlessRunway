import type { LookAhead, Planner, SpentGames } from '../../data/planner.ts'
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
import { date, dayOf, number, percent, plural, ROLE_NAMES } from '../../ui/format.ts'

/**
 * What Look ahead says, in words. "Usually" is only for the rule, which counts what pros did in the last
 * games. The subtraction is "about": it is no habit of anybody.
 */

const list = new Intl.ListFormat('en-US')

export const WORD: Record<Method, string> = { rule: 'usually', 'one-a-game': 'about', said: 'said' }

/** "about 8 left", next to the real number. Once it is played, "said 8, left 7". */
export const aheadCopy = ({ method, left, there }: Ahead): string =>
  method === 'said'
    ? `said ${number(left)}${there === undefined ? '' : `, left ${number(there)}`}`
    : `${WORD[method]} ${number(left)} left`

/** Over the runways that would fall short, on the sheet: what has to happen for it. */
export const ifCopy = ({ lookAhead }: Planner): string =>
  lookAhead && isFresh(lookAhead)
    ? `If pros pick like in the last ${lookAhead.games} games:`
    : 'If one comfort pick is spent per game:'

/** A light for screen readers, only where the rule speaks of that champion. */
export const chanceNote = (chance: number, game: number): string =>
  `still open about ${percent(chance)} of the time by Game ${game + 1}`

/** Two decimals: with one, 0.77 and 0.85 would be the same. */
const off = (hundredths: number) => (hundredths / 100).toFixed(2)

/** The gap of the test and the mean error that go with the age of the data. */
const testedOf = ({ freshDays, measured, ...known }: LookAhead) =>
  measured &&
  (isFresh({ freshDays, measured, ...known })
    ? { days: freshDays, error: measured.fresh }
    : { days: measured.old.days, error: measured.old.oneAGame })

/** How far it was from what happened. Null where nobody has measured it. */
export function errorCopy({ lookAhead }: Pick<Planner, 'lookAhead'>): string | null {
  const tested = lookAhead && testedOf(lookAhead)
  if (!tested) return null
  const { series, season } = lookAhead.measured!
  return `Tested on ${plural(series, 'series', 'series')} of the ${season} with ${tested.days} days without games: off by ${off(tested.error)} comfort picks on average.`
}

/**
 * The same in three short lines, for the panels: the last game used, what is done with it and how far it
 * was in the test. With recent games, one more for the lamps. Help and the methodology have the rest.
 */
export function shortCopy({ lookAhead, coverage, referenceDate }: Planner): string[] {
  if (!lookAhead || lookAhead.age === null) return []
  const { age, games, measured } = lookAhead
  const tested = testedOf(lookAhead)
  return [
    `Last game used: ${dayOf(coverage.days[1])}, ${plural(age, 'day')} before ${dayOf(referenceDate)}.`,
    ...(isFresh(lookAhead)
      ? [`It counts what pros picked in the last ${games} games.`, 'The level of a lamp: how often it is still open.']
      : ['So old, it only takes one away per game.']),
    ...(tested ? [`Off by ${off(tested.error)} on average: ${plural(measured!.series, 'series', 'series')}, ${measured!.season}.`] : []),
  ]
}

/** Why old data is not counted champion by champion. Only for Help: nothing on the screens does it. */
export function whyCopy({ lookAhead }: Planner): string | null {
  if (!lookAhead?.measured || isFresh(lookAhead)) return null
  const { freshDays, measured } = lookAhead
  return `In that same test, counting how often pros had picked each champion was off by ${off(measured.old.rule)}, so the app does it only with ${freshDays} days or less. That is why how often a champion was picked is no prediction: it did not tell which one goes first.`
}

/** "About 6 comfort picks in Game 2, 5 in Game 3 and 4 in Game 4." In a pool that the coach changed, champions. */
export function gamesAheadCopy(ahead: readonly (Ahead | null)[], isEdited = false): string | null {
  const [first, ...rest] = ahead.flatMap((one, game) => (one ? [{ one, game }] : []))
  if (!first) return null
  const start = `${WORD[first.one.method]} ${plural(first.one.left, isEdited ? 'champion' : 'comfort pick')} in Game ${first.game + 1}`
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

/** Of a champion with old data the count is only a record: it says so, and Help has the test. */
export const NOT_A_PREDICTION = 'Not a prediction.'

const EARLIER = 'Usually gone earlier'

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

/** The first two alone, for the sheet: they go next to the name of the player, or it would not fit on one page. */
export function earlierCopy(planner: Planner, { lights }: Starter, nameOf: (id: string) => string): string | null {
  const reference = referenceOf(planner)
  const { earlier } = reference ? orderOf(reference, lights.map(({ championId }) => championId)) : { earlier: [] }
  return earlier.length === 0 ? null : `${EARLIER}: ${earlier.slice(0, 2).map(nameOf).join(', ')}`
}

export interface Spending {
  text: string
  isMain: boolean
  /** Help has the test behind it. */
  hasTest?: boolean
}

/** Everything that the panel of a champion says of how early it goes. */
export function spendingCopy(
  planner: Planner,
  championId: string,
  owner: Starter | null,
  games: number,
): Spending[] {
  const picked = pickedCopy(planner, championId)
  if (!picked) return []
  const gone = goneCopy(planner, championId, games)
  const pool = owner && poolCopy(planner, owner)
  const isOnlyARecord = !gone && planner.lookAhead?.measured != null
  return [
    ...(gone ? [{ text: gone, isMain: true }] : []),
    { text: picked, isMain: false },
    ...(pool ? [{ text: pool, isMain: false }] : []),
    ...(isOnlyARecord ? [{ text: NOT_A_PREDICTION, isMain: false, hasTest: true }] : []),
  ]
}
