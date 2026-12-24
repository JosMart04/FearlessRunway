import type { OwnGames, PlayedGame, Planner } from '../../data/planner.ts'
import { MINIMUM_PICKS, reasonOf, type Candidate, type Closing, type PracticeList } from '../../engine/practice.ts'
import { recordOf, recordSize, starterOf, type Runway } from '../../engine/runway.ts'
import type { Lineups, Role, Side, Starter } from '../../engine/types.ts'
import { date, number, percent, plural, ROLE_NAMES } from '../../ui/format.ts'
import { leaguesCopy, optionsCopy, sourcesCopy } from './copy.ts'

/**
 * What the list of champions to practice says. Every line is a count, or a fact of the plan: never that a
 * champion suits the player, that it wins or that they will play it. That is for the coach.
 */

const list = new Intl.ListFormat('en-GB')
const DAY = 24 * 60 * 60 * 1000
/** The day that is some days before another. */
const daysBefore = (day: string, days: number) => new Date(Date.parse(day) - days * DAY).toISOString().slice(0, 10)

/**
 * The big number in one short sentence, over the list: "7 comfort picks and 2 to practice to choose from in Game 1."
 * Marking a champion changes its words and not how many lines it takes. Without comfort picks what is to practice goes
 * first: "1 to practice and no comfort picks in Game 1." With other changes of the coach it is the whole sentence of
 * the panels.
 */
export function numberCopy(runway: Runway, game: number, championName: (id: string) => string): string {
  const { starter, options, left, picked, pickedBefore, changes, recorded, lights } = runway
  if (lights.length === 0 && !picked && !runway.edited) return 'No comfort picks in this data.'
  const isPlain = options > 0 && changes.added + changes.removed === 0 && pickedBefore === null
  if (!isPlain || (picked && !lights.some(({ championId }) => championId === picked))) {
    return optionsCopy(runway, game, championName)
  }
  const hasNone = recorded.options === 0
  const what = changes.practice > 0 ? sourcesCopy(runway) : plural(recorded.options, 'comfort pick')
  const said = picked
    ? `${what} when picking ${championName(picked)}, ${number(left)} left now.`
    : `${what}${hasNone ? (recordSize(starter) > 0 ? ' left' : '') : ' to choose from'} in Game ${game + 1}.`
  return `${said[0]!.toUpperCase()}${said.slice(1)}`
}

/** "all 5 games", "Games 1 to 3", "Games 1, 3 and 5" or "Game 2". */
function gamesCopy(games: readonly number[], length: number): string {
  if (games.length === length) return `all ${length} games`
  const [first, last] = [games[0]!, games.at(-1)!]
  if (games.length === 1) return `Game ${first + 1}`
  const isRun = last - first === games.length - 1 && games.length > 2
  return `Games ${isRun ? `${first + 1} to ${last + 1}` : list.format(games.map((game) => String(game + 1)))}`
}

/** "Saint picks it in Game 3", or "LYON bans it in Game 2". */
export function closingCopy({ kind, game, side, role }: Closing, lineups: Lineups): string {
  const who = kind === 'ban' || role === null ? lineups[side].name : (starterOf(lineups, side, role).player ?? `${lineups[side].name}'s ${ROLE_NAMES[role]}`)
  return `${who} ${kind === 'ban' ? 'bans' : 'picks'} it in Game ${game + 1}`
}

/** In which games of the plan it is still open, and who takes it out of the others. */
export function openCopy({ open, closings }: Candidate, length: number, lineups: Lineups): string {
  const start = open.length === 0 ? 'Not open in any game' : `Open in ${gamesCopy(open, length)}`
  return [start, ...closings.map((closing) => closingCopy(closing, lineups))].map((one) => `${one}.`).join(' ')
}

/** "Pros 5%, 43 picks.": out of the picks of the role, which go once over the list. */
export const prosShareCopy = ({ picks }: Candidate, total: number): string =>
  `Pros ${percent(picks / total)}, ${plural(picks, 'pick')}.`

/** Whether it is in the pool of the direct opponent. Null when nobody knows: that is said once, over the list. */
export function rivalCopy({ rival: { has, games } }: Candidate, { player, role }: Starter): string | null {
  const pool = `${player ?? `their ${ROLE_NAMES[role]}`}'s pool`
  if (has === null) return null
  if (!has) return `Not in ${pool}.`
  return `In ${pool}: ${games === null ? 'added by you' : plural(games, 'game')}.`
}

/** Why the list cannot say what the direct opponent has. Null when it can. */
export function rivalUnknownCopy(rival: Starter, team: string): string | null {
  const { player, role, windowGames } = rival
  const as = ROLE_NAMES[role]
  switch (recordOf(rival)) {
    case 'known':
      return null
    case 'open-spot':
      return `${team} has no ${as} starter confirmed.`
    case 'no-games':
      return `What ${player} plays is not known: no games in this data.`
    case 'new-role':
      return `What ${player} plays as ${as} is not known: no record in this role.`
    case 'no-recent-games':
      return `What ${player} plays now is not known: no games in the last 365 days.`
    case 'small-sample':
      return `What else ${player} plays is not known: only ${plural(windowGames, 'game')} in the last 365 days.`
  }
}

/** The games of the player on one champion: in the year that counts for comfort picks, and before it. */
export interface Own {
  year: PlayedGame[]
  before: PlayedGame[]
}

export function ownOf({ games }: OwnGames, championId: string, { referenceDate, windowDays }: Pick<Planner, 'referenceDate' | 'windowDays'>): Own {
  const first = daysBefore(referenceDate, windowDays)
  const all = games[championId] ?? []
  return { year: all.filter(([day]) => day >= first), before: all.filter(([day]) => day < first) }
}

/**
 * "Loki: 1 game in the last year, 9 before." Null without any. In a new role, those games were not played in it.
 *
 * The last year ends the day of the series, so a game from just before it can be less than a year old for who reads
 * this. It is "over a year ago" only when it was already by the end of the data, and its day goes otherwise.
 */
export function ownCopy(
  { year, before }: Own,
  starter: Starter,
  { coverage, windowDays }: Pick<Planner, 'coverage' | 'windowDays'>,
): string | null {
  if (year.length + before.length === 0) return null
  const last = before.map(([day]) => day).toSorted().at(-1)
  const games =
    year.length > 0
      ? `${plural(year.length, 'game')} in the last year${before.length > 0 ? `, ${number(before.length)} before` : ''}`
      : `${plural(before.length, 'game')}, ${last! < daysBefore(coverage.days[1], windowDays) ? 'over a year ago' : `the last on ${date(last!)}`}`
  return `${starter.player}: ${games}${recordOf(starter) === 'new-role' ? `, usually as ${starter.recordedRole}` : ''}.`
}

/** Without any of its games. "On it", because "no games in this data" is what the app says of who has none at all. */
export const noneCopy = ({ player }: Starter, isWhole: boolean): string =>
  isWhole ? `${player}: no games on it in this data.` : `${player}: fewer than 2 games in the last year.`

/** Said once over the list, for a spot without games of its own to count. The line over it says why. */
export function ownNote({ player, role, recordedGames }: Starter, isWhole: boolean): string | null {
  if (player === null || recordedGames === 0) return `This is what pros pick as ${ROLE_NAMES[role]}.`
  return isWhole ? null : `Games of ${player} from before the last year are not in this app.`
}

/** Why the most picked one is not in view: a fact of the plan, and nothing else. */
export function whyNotCopy(one: Candidate, name: string, total: number, role: Role, lineups: Lineups): { text: string; sample: string } {
  return {
    text: `Why not ${name}? ${closingCopy(reasonOf(one)!, lineups)}.`,
    sample: `${percent(one.picks / total)} of ${ROLE_NAMES[role]} picks, ${number(one.picks)} of ${number(total)}`,
  }
}

/** The rest of the list, folded. */
export const moreCopy = (more: number, role: Role): string =>
  `${number(more)} more with ${MINIMUM_PICKS} or more picks as ${ROLE_NAMES[role]}`

export const emptyCopy = (role: Role): string =>
  `Nothing left to list: every champion with ${MINIMUM_PICKS} or more pro picks as ${ROLE_NAMES[role]} is in this pool, or you removed it.`

/** What the list has and how it is ordered. Under it, once. */
export function ruleCopy({ total }: PracticeList, side: Side, role: Role, lineups: Lineups, { windowDays, leagues }: Planner): string {
  const [who, rival] = [starterOf(lineups, side, role), starterOf(lineups, side === 'us' ? 'them' : 'us', role)]
  const order = [
    'open in more games of this plan',
    ...(recordOf(rival) === 'known' ? [`not in ${rival.player}'s pool`] : []),
    'picked more by pros',
  ]
  return `Champions outside ${who.player ?? 'this spot'}'s pool with ${MINIMUM_PICKS} or more of the ${number(total)} ${ROLE_NAMES[role]} picks of the last ${windowDays} days, ${leaguesCopy(leagues)}. Order: ${order.join(', then ')}. These are counts, not advice.`
}

/** One of the sheet of the staff: "Azir (open in Games 1 and 2, Saint picks it in Game 3; 102 of 872 picks)". */
export function sheetPracticeCopy(one: Candidate, name: string, total: number, length: number, lineups: Lineups): string {
  const where = openCopy(one, length, lineups).slice(0, -1).split('. ')
  const [first, ...others] = where
  return `${name} (${[first![0]!.toLowerCase() + first!.slice(1), ...others].join(', ')}; ${number(one.picks)} of ${number(total)} picks)`
}

/** Said once something is marked, or taken off. */
export const markedCopy = (name: string, isMarked: boolean): string =>
  isMarked ? `${name} added to practice. Undo takes it back.` : `${name} is off the list to practice.`
