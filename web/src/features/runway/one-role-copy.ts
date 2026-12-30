import type { Planner } from '../../data/planner.ts'
import { TURNS } from '../../engine/draft.ts'
import { gamesOpen, type Cell, type Column, type Effect, type OneRole } from '../../engine/one-role.ts'
import { rivalOf } from '../../engine/practice.ts'
import { hasList, recordOf, recordSize, starterOf, type Runway } from '../../engine/runway.ts'
import type { Series } from '../../engine/series.ts'
import { ROLES, type Lineups, type Role, type Side, type Starter } from '../../engine/types.ts'
import type { Unlit } from '../../engine/unlit.ts'
import { date, dayOf, number, plural, ROLE_NAMES } from '../../ui/format.ts'
import { baselineCopy, recordNote, type HeadlineCopy } from './copy.ts'
import { firstDayOf, gamesCopy } from './practice-copy.ts'
import type { NameOfPick } from './real-copy.ts'

/**
 * What the view of one role says. The numbers are the ones of the runways. Every count of older games says "in this
 * data", and nothing says that a player still has a champion: that is for the staff.
 */

const list = new Intl.ListFormat('en-US')

export const openCopy = (role: Role) => `See ${ROLE_NAMES[role]} game by game`
/** The same from the panel of the player, who has a name there already. */
export const allGamesCopy = (length: number) => `See all ${length} games`
export const GAMES_COPY = 'See its games'
export const CLOSE_COPY = 'All ten lanes'

const nameOf = ({ player, role }: Starter) => player ?? `the open ${ROLE_NAMES[role]} spot`

/** The titles of the groups. It is comfort, and not who can play it: the others have games on some of them too. */
export const groupCopy = (id: keyof OneRole['groups'], ours: Starter, theirs: Starter): string =>
  ({
    them: `Comfort for ${nameOf(theirs)}`,
    both: 'Comfort for both',
    us: `Comfort for ${nameOf(ours)}`,
    yours: 'Added by you',
    unlit: `Which of these does ${nameOf(ours)} still have?`,
  })[id]

/**
 * Why nobody knows what a player takes. Of who has no game at all in the new role the data can say it, and only of the
 * lineups that it comes with: of somebody that the coach moves, one game can be in that role, and the app does not know.
 */
export function whyCopy(starter: Starter, { coverage, teams }: Planner): string {
  const { player, playerId, role } = starter
  const isInFile = teams.some(({ starters }) => starters.some((one) => one.manualPool && one.playerId === playerId && one.role === role))
  if (recordOf(starter) === 'new-role' && isInFile) return `This data has no games of ${player} as ${ROLE_NAMES[role]}.`
  return (recordNote(recordOf(starter), { ...starter, lights: [] }, coverage) ?? '').replace(/ ?This runway starts empty\.$/, '')
}

/** Nothing lights the runway of this player: neither the record nor the coach. */
export const isNobodyKnown = ({ lights, removed = [] }: Starter) => lights.length + removed.length === 0

/** Without an alert, and with nothing planned. An alert has the words of the headline of the ten runways. */
export function calmCopy(views: Runway[], isBlank: boolean, planner: Planner): HeadlineCopy {
  const { starter, record } = views[0]!
  const { role, player } = starter
  if (isNobodyKnown(starter)) {
    return player === null
      ? { title: `Nobody is confirmed as ${ROLE_NAMES[role]}.`, detail: '' }
      : { title: `What ${player} plays as ${ROLE_NAMES[role]} is not known.`, detail: whyCopy(starter, planner) }
  }
  // A list that is being written is not a short pool yet, and a few games are not enough to say so.
  if (record !== 'known') {
    return hasList(starter)
      ? { title: `${ROLE_NAMES[role]} has the list that you write.`, detail: `${whyCopy(starter, planner)} Its alert waits until you go back to the ten lanes.`.trim() }
      : { title: `${ROLE_NAMES[role]} has too few games to judge.`, detail: whyCopy(starter, planner) }
  }
  if (isBlank) return { title: `Nothing is planned for ${ROLE_NAMES[role]} yet.`, detail: 'With nothing planned, every light is on.' }
  const least = Math.min(...views.map(({ options }) => options))
  return { title: `${ROLE_NAMES[role]} keeps ${number(least)} or more options in every game.`, detail: '' }
}

/**
 * "6 of Loki's 7 comfort picks are Saint's too." Never that they share none when one of the two is not known: of ours
 * the headline says it, and why.
 */
export function sharedCopy({ shared }: OneRole, ours: Starter, theirs: Starter, theirTeam: string): string {
  if (!shared) {
    if (recordOf(ours) !== 'known') return ''
    if (theirs.player === null) return `${theirTeam} has no ${ROLE_NAMES[theirs.role]} starter confirmed.`
    return `What ${theirs.lights.length > 0 ? 'else ' : ''}${theirs.player} plays as ${ROLE_NAMES[theirs.role]} is not known.`
  }
  if (shared.both === 0) return `${nameOf(ours)} and ${nameOf(theirs)} share no comfort picks.`
  return shared.both === shared.ours
    ? `All ${number(shared.ours)} comfort picks of ${nameOf(ours)} are ${nameOf(theirs)}'s too.`
    : `${number(shared.both)} of ${nameOf(ours)}'s ${plural(shared.ours, 'comfort pick')} ${shared.both === 1 ? 'is' : 'are'} ${nameOf(theirs)}'s too.`
}

/**
 * "Of those 7, Loki picks 5 and Saint 2." Who spends the comfort picks of our player. Empty with nothing planned. Where
 * the sentence before it does not count them, this one does.
 */
export function spentCopy({ groups, shared }: OneRole, ours: Starter, who: NameOfPick): string {
  const all = [...groups.both, ...groups.us]
  const by = new Map<string, number>()
  for (const { cells } of all) {
    const game = cells.findIndex(({ kind }) => kind === 'own' || kind === 'taken')
    const cell = cells[game]
    if (!cell || (cell.kind !== 'own' && cell.kind !== 'taken')) continue
    const name = cell.kind === 'own' ? nameOf(ours) : who(game, cell.side, cell.role)
    by.set(name, (by.get(name) ?? 0) + 1)
  }
  if (by.size === 0) return ''
  const own = by.get(nameOf(ours)) ?? 0
  by.delete(nameOf(ours))
  const others = [...by].toSorted(([, a], [, b]) => b - a).map(([name, count]) => `${name} ${number(count)}`)
  const never = all.length - own - [...by.values()].reduce((sum, count) => sum + count, 0)
  const those = !shared?.both
    ? `${nameOf(ours)}'s ${plural(all.length, 'comfort pick')}`
    : all.length === 1
      ? 'that one'
      : `those ${number(all.length)}`
  return `Of ${those}, ${list.format([`${nameOf(ours)} picks ${number(own)}`, ...others])}.${never > 0 ? ` Nobody picks the other ${never === 1 ? 'one' : number(never)}.` : ''}`
}

/** What the number is counted from, with the two medians of the league. */
export function sampleCopy(ours: Starter, planner: Planner): string {
  if (ours.windowGames === 0 || recordSize(ours) === 0) return ''
  return `${nameOf(ours)}: ${plural(recordSize(ours), 'comfort pick')} from ${plural(ours.windowGames, 'game')} in this data since ${date(firstDayOf(planner))}. ${baselineCopy(ours.role, planner)}`
}

export const askedCopy = (planner: Planner) =>
  `Played before ${date(firstDayOf(planner))}, in this data. They count only if you say so.`
export const NOBODY_KNOWS = 'This data cannot tell. The staff can.'

export const onceCopy = (names: string[], ours: Starter, planner: Planner): string | null =>
  names.length === 0
    ? null
    : `Outside this list, ${nameOf(ours)} played ${names.length === 1 ? 'this one' : 'these'} once since ${date(firstDayOf(planner))}, in this data: ${names.join(', ')}.`

/** Under an unlit champion: its games, with the ones since, and the real last day. */
export function footCopy({ before, since }: Unlit): { count: string; unit: string; last: string } {
  const [day] = (since[0] ?? before[0])!
  return {
    count: since.length === 0 ? number(before.length) : `${number(before.length)} + ${number(since.length)}`,
    unit: 'games',
    last: new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
  }
}

/**
 * In which games it is open at the turn of its player, and who takes it: "Open in Games 1 to 3. Yeon picks it in
 * Game 3, after Loki's turn." In the view the pick of the player is drawn. In words alone, as on the sheet, it is said.
 */
export function openInCopy(
  { championId, cells, side }: Pick<Column, 'championId' | 'cells' | 'side'>,
  series: Series,
  lineups: Lineups,
  role: Role,
  who: NameOfPick,
  isAlone = false,
): string {
  const open = gamesOpen(series, { side, role }, championId)
  const player = nameOf(starterOf(lineups, side, role))
  const start = open.length === 0 ? 'Not open in any game.' : `Open in ${gamesCopy(open, cells.length)}.`
  const taken = cells.flatMap((cell, game) => {
    if (cell.kind === 'own' && isAlone) return [`${player} picks it in Game ${game + 1}.`]
    if (cell.kind !== 'taken' && cell.kind !== 'banned') return []
    const by = cell.kind === 'banned' ? `${lineups[cell.side].name} bans` : `${who(game, cell.side, cell.role)} picks`
    // Only what still counted needs it: without it, the game would seem to be a mistake.
    return [`${by} it in Game ${game + 1}${open.includes(game) ? `, after ${player}'s turn` : ''}.`]
  })
  return [start, ...taken].join(' ')
}

const step = ({ game, from, to }: Effect) => `Game ${game + 1} from ${number(from)} to ${number(to)}`

/** The games that matter: the ones that were critical and change or, if none does, the ones that were low. */
export function effectCopy(effects: readonly Effect[], isAnswered: boolean): string {
  if (effects.length === 0) return 'It changes no game of this plan.'
  const at = (level: Effect['before']) => effects.filter(({ before }) => before === level)
  const said = at('critical').length > 0 ? at('critical') : at('low')
  if (said.length === 0) return `One more option in ${plural(effects.length, 'game')}.`
  if (!isAnswered) return `It would take ${said.map(step).join(', ')}.`
  return `${said.map((one, index) => (index === 0 ? step(one).replace(' from', ' goes from') : step(one))).join(', ')}.`
}

/** "Azir counts in all 5 games." */
export const countsCopy = (name: string, games: readonly number[], length: number) =>
  games.length === 0 ? `${name} counts in no game of this plan.` : `${name} counts in ${gamesCopy(games, length)}.`

/** Everything that this data has on it, and nothing on whether the player still has it. */
export function evidenceCopy({ championId, before, since }: Unlit, ours: Starter, theirs: Starter, planner: Planner): string {
  const first = date(firstDayOf(planner))
  const own =
    since.length === 0
      ? `${plural(before.length, 'game')}, the last on ${date(before[0]![0])}`
      : `${plural(before.length, 'game')} before ${first} and ${number(since.length)} since, on ${date(since[0]![0])}`
  const { has, games } = rivalOf(theirs, championId)
  const last = theirs.lights.find((light) => light.championId === championId)?.lastPlayed
  const rival =
    has === null
      ? ''
      : !has
        ? `Not in ${nameOf(theirs)}'s pool.`
        : games === null
          ? `In ${nameOf(theirs)}'s pool: added by you.`
          : `${nameOf(theirs)}: ${number(games)} since ${first}, the last on ${date(last!)}.`
  return [`In this data, ${nameOf(ours)}: ${own}.`, rival, prosCopy(championId, ours.role, planner)].filter(Boolean).join(' ')
}

/** "Pros as Mid: 8 of the last 200 picks, May 24 to Oct 12, 2026." A count of the past. Empty where it is not known. */
export function prosCopy(championId: string, role: Role, { champions, lookAhead }: Planner): string {
  if (!lookAhead) return ''
  const at = ROLES.indexOf(role)
  const total = champions.reduce((sum, { spentAs }) => sum + (spentAs?.[at] ?? 0), 0)
  if (total === 0) return ''
  const picks = champions.find(({ id }) => id === championId)?.spentAs?.[at] ?? 0
  const [first, last] = lookAhead.days
  const days = `${first.slice(0, 4) === last.slice(0, 4) ? dayOf(first) : date(first)} to ${date(last)}`
  return `Pros as ${ROLE_NAMES[role]}: ${picks === 0 ? 'none' : number(picks)} of the last ${number(total)} picks, ${days}.`
}

export const PRACTICE_NOTE = 'Counted as if it were ready. Only practice makes it so.'

/** What an answer did, said once for who does not see the lights. */
export const answeredCopy = (name: string, player: string, answer: 'added' | 'practice' | null): string =>
  answer === 'added'
    ? `You said ${player} still has ${name}. Undo takes it back.`
    : answer === 'practice'
      ? `${name} is to practice. Undo takes it back.`
      : `${name} is unlit again, and does not count.`

/** A comfort pick that was pressed: whose it is, and what happens to it. */
export function comfortCopy(column: Column, name: string, series: Series, lineups: Lineups, role: Role, who: NameOfPick): string {
  const { games } = column
  const [ours, theirs] = [starterOf(lineups, 'us', role), starterOf(lineups, 'them', role)]
  const has = [
    games.us !== null && `${nameOf(ours)} ${plural(games.us, 'game')}`,
    games.them !== null && `${nameOf(theirs)} ${plural(games.them, 'game')}`,
  ].filter((one) => one !== false)
  const whose = has.length === 0 ? 'added by you' : has.join(', ')
  return `${name}: ${whose}. ${openInCopy(column, series, lineups, role, who)}`
}

/** The name of a cell for the drawing: who picks it, or which team bans it. Null when nobody does. */
export function cellName(cell: Cell, game: number, owner: { side: Side; role: Role }, lineups: Lineups, who: NameOfPick): string | null {
  // "LYON's Top" is too long for a column: the square has the color of the team, and here its name is enough.
  const short = (side: Side, role: Role) => who(game, side, role).replace(/'s \w+$/, '')
  switch (cell.kind) {
    case 'own':
      return short(owner.side, owner.role)
    case 'taken':
      return short(cell.side, cell.role)
    case 'banned':
      return `${lineups[cell.side].name} ban`
    default:
      return null
  }
}

/** A column for a screen reader: the drawing says nothing to it. */
export function columnCopy(column: Column, name: string, series: Series, lineups: Lineups, role: Role, who: NameOfPick): string {
  const { unlit, answer } = column
  if (!unlit) return comfortCopy(column, name, series, lineups, role, who)
  const said = answer === 'added' ? 'you said still has it' : answer === 'practice' ? 'to practice' : 'unlit, does not count'
  return `${name}, ${said}. ${plural(unlit.before.length + unlit.since.length, 'game')} in this data. ${openInCopy(column, series, lineups, role, who)}`
}

/** "Game 4: 2 options, critical". */
export const rowCopy = ({ options, level }: Pick<Runway, 'options' | 'level'>, game: number) =>
  `Game ${game + 1}: ${plural(options, 'option')}${level === 'low' || level === 'critical' ? `, ${level}` : ''}`
export const unknownRowCopy = (game: number) => `Game ${game + 1}: not known`

export const isBlankSeries = ({ games }: Series) => games.every(({ slots }) => slots.length === TURNS.length && slots.every((slot) => !slot))
