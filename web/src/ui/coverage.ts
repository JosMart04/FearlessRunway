import type { Coverage, LookAhead, Planner } from '../data/planner.ts'
import { date, plural } from './format.ts'

/** What the data has and what it does not, in words. Every date comes from the data itself. */

const list = new Intl.ListFormat('en-US')
const either = new Intl.ListFormat('en-US', { type: 'disjunction' })
const DAY = 24 * 60 * 60 * 1000

/** Days before the end of the data from which a last game is worth saying. */
const OLD = 60

/** Long enough before the last day of the data for a reader to think that something is missing. */
export const isOld = (day: string | null | undefined, { days: [, last] }: Coverage): boolean =>
  day != null && Date.parse(last) - Date.parse(day) >= OLD * DAY

/** Leagues of the last season that stop long before the others. */
const stopped = (coverage: Coverage) => {
  const season = Math.max(...coverage.leagues.map((one) => one.season))
  return coverage.leagues.filter((one) => one.season === season && isOld(one.last, coverage))
}

const absent = (coverage: Coverage): string[] => [
  ...coverage.missing,
  ...stopped(coverage).map(({ league, last }) => `the ${league} after ${date(last)}`),
]

export function missingCopy(coverage: Coverage): string {
  const all = absent(coverage)
  return all.length === 0 ? '' : `Not in this data: ${list.format(all)}.`
}

/** The same where it has to be short: the first one, and how many more there are to read somewhere else. */
export function missingShort(coverage: Coverage): { first: string; more: number } | null {
  const [first, ...rest] = absent(coverage)
  return first === undefined ? null : { first, more: rest.length }
}

/** Next to a player without games. It says what is not here, and not where they played. */
export const notCoveredCopy = ({ missing }: Coverage): string =>
  missing.length === 0 ? '' : `It does not cover ${either.format(missing)}.`

/** Short: it goes at the end of every screen, next to what opens the rest. */
export const coverageLine = ({ days: [, last] }: Coverage): string => `Data to ${date(last)}:`

/** Recent enough for Look ahead to count what pros picked. */
export const isFresh = ({ age, freshDays }: LookAhead): boolean => age !== null && age <= freshDays

/** The last game used, the days since then and what is done with it. */
export function methodCopy({ lookAhead, coverage, referenceDate }: Planner): string | null {
  if (!lookAhead || lookAhead.age === null) return null
  const { age, freshDays, games } = lookAhead
  const last = `Last game used: ${date(coverage.days[1])}, ${plural(age, 'day')} before ${date(referenceDate)}.`
  return isFresh(lookAhead)
    ? `${last} With ${freshDays} days or less, Look ahead counts how often pros spent each champion in the last ${games} games.`
    : `${last} After more than ${freshDays} days without games, Look ahead only takes one comfort pick away for each game without a plan.`
}
