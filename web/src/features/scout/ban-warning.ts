import type { Count, Scout, Tendency } from '../../data/scout.ts'
import { countOf, halvesOf, rateOf } from '../../engine/scout.ts'
import { number, percent, plural } from '../../ui/format.ts'
import { changeCopy } from './copy.ts'

/**
 * Whether the opponent bans a champion of ours more than the league, said before anybody picks it. By the
 * rule of Scout: 20 games or more where it could, 10 times or more and 8 points over the league. They are
 * bans of the past, and never a promise of the next one.
 */
export type KnownBans = { kind: 'waiting' } | { kind: 'failed'; retry: () => void } | { kind: 'ready'; scout: Scout }

export interface BanWarning {
  /** Whole, for the panel and for the sheet. */
  text: string
  /** For a turn of the draft, after the name of the champion. */
  short: string
}

const rate = (count: Count) => `${percent(rateOf(count))} of ${number(count[1])}`
const outOf = ([times, total]: Count) => `${number(times)} of ${number(total)}`

/** The ban of a champion that passes the rule, of the opponent and not of whoever plays for it. */
export const banOf = (scout: Scout, opponent: number, championId: string): Tendency | undefined =>
  scout.teams[opponent]?.bans.find(({ kind, subject }) => kind === 'ban' && subject === championId)

/** Null when the opponent does not ban it more than the league: only with the report at hand. */
export function banWarning(scout: Scout, opponent: number, championId: string): BanWarning | null {
  const ban = banOf(scout, opponent, championId)
  if (!ban) return null
  const team = scout.teams[opponent]!
  const count = countOf(ban)
  const [first, second] = halvesOf(ban, team.firstHalf)
  const [before, after] = ban.leagueHalves
  const change = ban.change
    ? ` ${changeCopy(ban.change)}: ${outOf(first)}, then ${outOf(second)}. League ${rate(before)}, then ${rate(after)}.`
    : ''
  return {
    text: `${team.name} banned it in ${number(count[0])} of the ${plural(count[1], 'game')} of the ${scout.league} where it could (${percent(rateOf(count))}). League: ${rate(ban.league)}.${change}`,
    short: `${team.name} bans it more than the league, ${outOf(count)} against ${rate(ban.league)}`,
  }
}

/** Said when the report did not come. Silence would look like "they do not ban it". */
export const uncheckedCopy = (team: string) => `The bans of ${team} could not be checked.`

/** The same for a team with too few games to tell a habit. */
export function fewGamesCopy({ teams, rule, league }: Scout, opponent: number): string | null {
  const { name, games } = teams[opponent]!
  if (games.length >= rule.games) return null
  return `${name} has ${plural(games.length, 'game')} in the ${league}: not enough to say what it bans.`
}
