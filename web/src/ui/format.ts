import type { Role } from '../engine/types.ts'

export const ROLE_NAMES: Record<Role, string> = {
  top: 'Top',
  jungle: 'Jungle',
  mid: 'Mid',
  bot: 'Bot',
  support: 'Support',
}

export const number = (value: number) => value.toLocaleString('en-US')
export const percent = (rate: number) => `${Math.round(rate * 100)}%`
export const plural = (count: number, one: string, many = `${one}s`) =>
  `${number(count)} ${count === 1 ? one : many}`

export const date = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })

/** "Jul 31": for where the year goes without saying. */
export const dayOf = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

/** "Jan 26 to Oct 3", next to a season that has the year of both days: "LCS 2026". Any other day keeps its own. */
export const daysCopy = (first: string, last: string, season: string) =>
  [first, last].map((day) => (season.endsWith(day.slice(0, 4)) ? dayOf(day) : date(day))).join(' to ')
