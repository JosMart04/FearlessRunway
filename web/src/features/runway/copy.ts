import { hasGames, NO_GAMES_COPY } from '../../engine/champions.ts'
import type { Chance } from '../../engine/curve.ts'
import type { Action, Cost, Pain, ProPicks } from '../../engine/decision.ts'
import { TURNS, turnSide } from '../../engine/draft.ts'
import type { Comparison, Headline } from '../../engine/headline.ts'
import {
  hasList,
  isOnlyPractice,
  isMilder,
  recordLevel,
  recordOf,
  recordSize,
  type Level,
  type LightState,
  type RecordStatus,
  type Runway,
} from '../../engine/runway.ts'
import type { GameDraft, Refusal } from '../../engine/series.ts'
import {
  ROLES,
  SIDES,
  type ActionKind,
  type Lineups,
  type Role,
  type Side,
  type Starter,
} from '../../engine/types.ts'
import type { Coverage, Planner } from '../../data/planner.ts'
import { isOld, notCoveredCopy } from '../../ui/coverage.ts'
import { date, dayOf, number, percent, plural, ROLE_NAMES } from '../../ui/format.ts'
import type { ExampleState } from './plan.ts'

export { date, number, percent, plural, ROLE_NAMES } from '../../ui/format.ts'

export const LEVEL_NAMES: Record<Level, string | null> = {
  clear: null,
  low: 'Low',
  critical: 'Critical',
  unknown: null,
}

const list = new Intl.ListFormat('en-US')

/** The only thing that the coach did to this pool is to mark what to practice. */
const isPracticeAlone = ({ lights, removed = [] }: Starter) =>
  removed.length === 0 && lights.some((light) => light.practice) && lights.every((light) => !light.added || light.practice)

/** Why a runway has no lights, or not enough of them to judge. Null when it can be judged. */
export function recordNote(record: RecordStatus, starter: Starter, coverage: Coverage): string | null {
  const { player, recordedGames, recordedRole, role, windowGames, lastPlayed } = starter
  const listed = hasList(starter)
  const yours = starter.lights.some((light) => light.practice)
    ? 'These champions are your list, some of them to practice.'
    : 'These comfort picks are your list.'
  // What is only to practice is said next to the number, and is no list of what the player takes.
  const lights = listed ? yours : starter.lights.length === 0 && 'This runway starts empty.'
  const said = (...parts: (string | false)[]) => parts.filter(Boolean).join(' ')
  switch (record) {
    case 'known':
      return null
    case 'open-spot':
      return said(`No ${ROLE_NAMES[role]} starter confirmed.`, lights)
    case 'no-games':
      return said(`No games of ${player} in this data.`, notCoveredCopy(coverage), listed && yours)
    case 'new-role': {
      // "Usually", and not "all": the role of a single game is inferred and can be wrong.
      const elsewhere = recordedRole ? `, usually as ${recordedRole}` : ''
      return said(`${plural(recordedGames, 'game')} in this data${elsewhere}. No record as ${role}.`, listed && yours)
    }
    case 'no-recent-games':
      return said(
        `No games of ${player} in this data in the last 365 days.`,
        lastPlayed != null && `The last one is from ${date(lastPlayed)}.`,
        listed && yours,
      )
    case 'small-sample':
      return `Not enough games in this data: ${number(windowGames)} in the last 365 days.`
  }
}

/** Until when the data has a player, when that is long before its end. Null when there is nothing to warn of. */
export function lastGameCopy({ player, lastPlayed }: Starter, coverage: Coverage): string | null {
  if (lastPlayed == null || !isOld(lastPlayed, coverage)) return null
  return `The last game of ${player} in this data is from ${date(lastPlayed)}. The data goes on until ${date(coverage.days[1])}.`
}

/**
 * What a pool is counted from: "7 comfort picks from 32 games in this data in the last 365 days, the last on Oct 3,
 * 2026." The day goes only in a plan: a replay has the pools of its own day. An old one has a sentence of its own.
 */
export function countedCopy({ starter, edited }: Runway, { coverage, windowDays }: Planner, isPlan: boolean): string {
  const { lastPlayed, windowGames } = starter
  const last = isPlan && lastPlayed != null && !isOld(lastPlayed, coverage) ? `, the last on ${date(lastPlayed)}` : ''
  return `${edited ? 'The record' : 'The pool'}: ${plural(recordSize(starter), 'comfort pick')} from ${plural(windowGames, 'game')} in this data in the last ${windowDays} days${last}.`
}

/** What to say of a pick from outside the known comfort picks. Never more than the record holds. */
export function outsideCopy(record: RecordStatus): string {
  switch (record) {
    case 'known':
      return 'not a comfort pick'
    case 'small-sample':
      return 'not enough games'
    case 'no-recent-games':
      return 'no recent games'
    default:
      return 'no record in this role'
  }
}

/** The same for one runway, where the coach may have had a say. */
export function outsideNote({ record, starter }: Runway, championId: string): string {
  if (starter.removed?.some((light) => light.championId === championId)) return 'removed by you'
  if (!hasGames(championId)) return NO_GAMES_COPY
  return record !== 'known' && hasList(starter) ? 'not on your list' : outsideCopy(record)
}

/** Nobody has the champion as a comfort pick, or nobody that the record can speak for. */
export function nobodyCopy(lineups: Lineups): string {
  const short = SIDES.flatMap((side) => lineups[side].starters).filter(
    (starter) => recordOf(starter) !== 'known',
  )
  const names = (starters: Starter[]) =>
    list.format(starters.map(({ player, role }) => player ?? `the open ${ROLE_NAMES[role]} spot`))
  const [listed, unknown] = [short.filter(hasList), short.filter((starter) => !hasList(starter))]
  if (short.length === 0) return 'Not a comfort pick for anyone in this matchup.'
  return [
    'Not a comfort pick for any player with enough games in this data.',
    listed.length > 0 && `Not on your list for ${names(listed)}.`,
    unknown.length > 0 && `Unknown for ${names(unknown)}.`,
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * Said wherever a percentage goes with a pool that the coach changed: its count is the one from
 * before, so it does not match the number on the screen. Null when nothing was added or removed.
 */
export function beforeCopy({ lights, removed = [] }: Starter): string | null {
  const changes = lights.filter((light) => light.added).length + removed.length
  return changes === 0 ? null : `before your ${changes === 1 ? 'change' : 'changes'}`
}

/**
 * Where the options of an edited pool come from: "7 comfort picks and 1 that you added". Not "in this data": what
 * the coach adds can have games there too, only not enough of them in the year. What is to practice goes apart, "5 comfort picks and 2 to practice": nobody should read that the player has seven of them.
 */
export function sourcesCopy({
  options,
  recorded,
  changes: { added, practice, removed },
}: Pick<Runway, 'options' | 'recorded' | 'changes'>): string {
  if (practice > 0) {
    if (added + removed === 0) {
      return recorded.options === 0
        ? `${number(practice)} to practice and no comfort picks`
        : `${plural(recorded.options, 'comfort pick')} and ${number(practice)} to practice`
    }
    const others = { options: options - practice, recorded, changes: { added, practice: 0, removed } }
    return `${sourcesCopy(others)}, plus ${number(practice)} to practice`
  }
  if (recorded.options === 0 && added > 0) {
    return options === 1 ? 'added by you' : `all ${number(options)} added by you`
  }
  const comfort = plural(recorded.options, 'comfort pick')
  if (removed === 0) return added === 0 ? comfort : `${comfort} and ${number(added)} that you added`
  return `${comfort}, and you removed ${number(removed)}${added > 0 ? ` and added ${number(added)}` : ''}`
}

/**
 * The curve of a runway. It only ever describes the record: with a pool that the coach changed, it
 * says that its count is the one from before, because it is not the number on the screen.
 */
export function curveCopy(
  { record, starter, recorded }: Pick<Runway, 'record' | 'starter' | 'recorded'>,
  chance: (options: number) => Chance | null,
  options = recorded.options,
): string {
  if (record !== 'known') {
    return hasList(starter) ? 'No percentage: it only describes champions with pro games.' : ''
  }
  const text = chanceCopy(options, chance(options))
  // The number of comfort picks is on the screen, next to the ones to practice: there is no "before".
  if (isPracticeAlone(starter)) {
    const found = chance(options)
    return !found || options === 0
      ? ''
      : `With ${plural(options, 'comfort pick')}, pros took one ${percent(found.rate)} of the time (${number(found.picks)} picks).`
  }
  const before = beforeCopy(starter)
  if (before === null || text === '') return text
  return `In this data, ${before}: ${text[0]!.toLowerCase()}${text.slice(1)}`
}

export function exampleCopy(state: Exclude<ExampleState, 'none'>): HeadlineCopy {
  return state === 'original'
    ? {
        title: 'Example series.',
        detail:
          'Filled by one rule: each player takes their most-played comfort champion still free. Not a prediction or a recommendation.',
      }
    : {
        title: 'Edited example.',
        detail:
          'It started as the example series and was edited. Not a prediction or a recommendation.',
      }
}

/** The end of a draft, in the place of what the last pick did. */
export const completeCopy = (game: number) => `Game ${game + 1} is complete.`

/** It needs the place of what is said of the first pick to fit in two lines. */
export const isLongMessage = (message: string | null) => message !== null && message.length > 64

/** Said when a change throws work away. Null when there was nothing to lose. */
export function removedCopy(
  what: string,
  { pick, ban }: Record<ActionKind, number>,
  { notes = false, twin = false } = {},
) {
  const parts = [
    pick > 0 && plural(pick, 'pick'),
    ban > 0 && plural(ban, 'ban'),
    twin && 'your second plan',
    notes && 'your staff notes',
  ].filter((part) => part !== false)
  if (parts.length === 0) return null
  const one = pick + ban + Number(twin) === 1 && !notes
  return `${what}: ${list.format(parts)} removed. Undo brings ${one ? 'it' : 'them'} back.`
}

export interface HeadlineCopy {
  title: string
  detail: string
}

/** Our own team goes without its name, except where neither of the two is ours. */
const nameOf = (side: Side, role: Role, lineups: Lineups, both: boolean) =>
  side === 'us' && !both ? ROLE_NAMES[role] : `${lineups[side].name}'s ${ROLE_NAMES[role]}`

/** The end of "Mid is Cloud9's shortest runway", when not every number was compared. */
export const BASIS: Record<Comparison['basis'], string> = {
  'every-number': '',
  record: ' in this data',
  'enough-games': ' with enough games',
}

/** What the headline leaves out because nothing lights it. The last thing of its detail. Empty when every runway is there. */
export function unknownCopy(unknown: Runway[]): string {
  const [one] = unknown
  if (!one) return ''
  const names = unknown.map(({ starter }) => ROLE_NAMES[starter.role])
  if (unknown.length > 1) return `${list.format(names)} are not known.`
  switch (one.record) {
    case 'open-spot':
      return `${names[0]} has no starter yet.`
    case 'new-role':
      return `${names[0]} is new in the role.`
    case 'no-recent-games':
      return `${names[0]} has no games in this data in the last 365 days.`
    case 'small-sample':
      return `${names[0]} has ${plural(one.starter.windowGames, 'game')} in this data in the last 365 days, not enough.`
    default:
      return `${names[0]} has no games in this data.`
  }
}

/** Why a smaller number on the screen does not deny the headline. Empty when there is none. */
export function othersCopy(others: Runway[]): string {
  return others
    .map(({ starter, options, record, changes }) => {
      const start = `${ROLE_NAMES[starter.role]} has ${number(options)}`
      if (isOnlyPractice(starter)) return `${start}, to practice.`
      if (hasList(starter) && record !== 'known') return `${start}, from your list.`
      if (record !== 'known' && changes.practice > 0) return `${start}, ${number(changes.practice)} of them to practice.`
      return record === 'known'
        ? `${start} after your changes.`
        : `${start}, from only ${plural(starter.windowGames, 'game')} in this data.`
    })
    .join(' ')
}

export function headlineCopy(
  result: Headline,
  lineups: Lineups,
  planner: Planner,
  chance: (options: number) => Chance | null,
  { nameBoth = false } = {},
): HeadlineCopy {
  if (result.kind === 'no-data') {
    return {
      title: `Not enough games to compare ${lineups.us.name}'s runways.`,
      detail: `It takes ${planner.minimumGames} games in the last ${planner.windowDays} days to judge one.`,
    }
  }
  const { runway } = result
  const { role, player, windowGames } = runway.starter
  // Where neither team is ours, every player has a record.
  const unknown = nameBoth ? '' : unknownCopy(result.unknown)
  const said = (...parts: string[]) => parts.filter(Boolean).join(' ')
  if (result.kind === 'shortest') {
    const { larger } = result
    // It speaks of whole pools: what the draft takes from them is the number of the runway.
    const { lights, removed = [] } = runway.starter
    const recorded = recordSize(runway.starter)
    const pool = `${player} has ${plural(recorded, 'comfort pick')} in ${number(windowGames)}`
    const year = `in this data in the last ${planner.windowDays} days`
    const more =
      larger && `${larger.starter.player} ${number(recordSize(larger.starter))} in ${number(larger.starter.windowGames)}`
    const start = {
      options: lights.length,
      recorded: { options: recorded, left: recorded },
      changes: {
        added: lights.filter((light) => light.added && !light.practice).length,
        practice: lights.filter((light) => light.practice).length,
        removed: removed.length,
      },
    }
    const whose = !unknown
      ? `${lineups.us.name}'s shortest runway`
      : result.basis === 'record'
        ? 'the shortest runway'
        : 'the shortest known runway'
    // The runway itself has the median of the league. Somebody else to name leaves less room.
    const baseline = unknown ? '' : baselineCopy(role, planner)
    return {
      title: `${ROLE_NAMES[role]} is ${whose}${BASIS[result.basis]}.`,
      detail: runway.edited
        ? said(
            othersCopy(result.others),
            `${player} starts with ${plural(start.options, 'champion')}: ${sourcesCopy(start)}. The record is ${plural(windowGames, 'game')} ${year}.`,
            baseline,
            unknown,
          )
        : more
          ? said(
              othersCopy(result.others),
              `Few games in this data make a pool look short: ${pool}, ${more}.`,
              // Right after "in this data", it does not have to say it again.
              unknown.replace(/ no games in this data\.$/, ' none.'),
            )
          : said(othersCopy(result.others), `${pool} ${windowGames === 1 ? 'game' : 'games'} ${year}.`, baseline, unknown),
    }
  }
  const name = nameOf(runway.side, role, lineups, nameBoth)
  const verb =
    result.kind === 'low'
      ? 'is running short'
      : runway.options === 0
        ? 'runs out of runway'
        : 'is almost out of runway'
  return {
    title: `${name} ${verb} in Game ${result.game + 1}.`,
    // Who has no games does not change an alert: the runway says it. A percentage is only for comfort picks.
    detail: said(
      `${player ?? 'The open spot'} ${runway.picked && nameBoth ? 'had' : 'has'} ${choiceCopy(runway)}.`,
      runway.record === 'known' && runway.changes.added + runway.changes.practice > 0 ? '' : curveCopy(runway, chance),
    ),
  }
}

/** "5 comfort picks to choose from", and where they come from when the coach changed the pool. */
const choiceCopy = (runway: Runway) =>
  runway.options === 0
    ? `no ${runway.edited ? 'champion' : 'comfort pick'} left to choose from`
    : isPracticeAlone(runway.starter) && runway.changes.practice > 0
    ? sourcesCopy(runway)
    : runway.edited
    ? `${plural(runway.options, 'champion')} to choose from: ${sourcesCopy(runway)}`
    : `${plural(runway.options, 'comfort pick')} to choose from`

/** Empty with none left: nobody can pick a comfort champion then, and a percentage would say nothing. */
export function chanceCopy(options: number, chance: Chance | null): string {
  if (!chance || options === 0) return ''
  return `With ${number(options)} left, pros picked a comfort champion ${percent(chance.rate)} of the time (${number(chance.picks)} picks).`
}

/** "LCS and LEC 2026": a season that they share is said once. */
export function leaguesCopy(leagues: string[]): string {
  const season = / \d{4}$/.exec(leagues[0] ?? '')?.[0]
  return season && leagues.every((league) => league.endsWith(season))
    ? `${list.format(leagues.map((league) => league.slice(0, -season.length)))}${season}`
    : list.format(leagues)
}

export function baselineCopy(
  role: Role,
  { baselines, leagues }: Planner,
  /** False right after the name of the role. */
  hasRole = true,
): string {
  const { players, medianLights, medianGames } = baselines[role]
  if (medianLights === null) return ''
  const whose = hasRole ? ` for ${ROLE_NAMES[role]}` : ''
  const sample = `(${plural(players, 'player')}, ${leaguesCopy(leagues)})`
  // A replay says nothing of the games. They are two medians: no player has to have both.
  if (medianGames == null) return `League median${whose}: ${medianLights} ${sample}.`
  return `League medians${whose}: ${plural(medianLights, 'comfort pick')}, ${plural(Math.round(medianGames), 'game')} ${sample}.`
}

/** The two lines next to the big number: what it counts, then its sample and league median. */
export function laneCopy(
  runway: Runway,
  { baselines, coverage }: Planner,
  championName: (id: string) => string,
  /** The line of Look ahead takes the place of one of them. */
  isAhead = false,
): [string | null, string | null] {
  const [first, second] = bothLines(runway, { baselines, coverage }, championName)
  if (!isAhead) return [first, second]
  const { medianLights } = baselines[runway.starter.role]
  const isPlain = !runway.picked && !runway.edited && runway.record === 'known'
  // Next to the day of an old last game there is no room for the median: it is in the panel.
  const hasMedian = isPlain && medianLights !== null && !isOld(runway.starter.lastPlayed, coverage)
  return [hasMedian ? `${first?.replace(/^from /, '')}, median ${medianLights}` : first, null]
}

/** Nothing where the league has no median, like the night before a series: the line goes away. */
const medianCopy = (median: number | null) => (median === null ? null : `league median ${median}`)

function bothLines(
  runway: Runway,
  { baselines, coverage }: Pick<Planner, 'baselines' | 'coverage'>,
  championName: (id: string) => string,
): [string | null, string | null] {
  const { starter, record, picked, pickedBefore, options, left, lights, edited } = runway
  if (picked && pickedBefore !== null) {
    return [`${championName(picked)} is gone:`, `played in Game ${pickedBefore + 1}`]
  }
  if (edited) return editedLaneCopy(runway, baselines[starter.role].medianLights)
  if (lights.length === 0) return [null, null]
  const { lastPlayed, windowGames } = starter
  const games = plural(windowGames, 'game')
  const sample = isOld(lastPlayed, coverage) ? `${games}, to ${dayOf(lastPlayed!)}` : `from ${games}`
  if (record === 'small-sample') {
    return ['Not enough games', picked ? `at pick, ${left} left now` : sample]
  }
  if (picked) return [options === 1 ? 'option at pick' : 'options at pick', `${left} left now`]
  return [sample, medianCopy(baselines[starter.role].medianLights)]
}

const SHORT_RECORD: Record<Exclude<RecordStatus, 'known' | 'new-role'>, string> = {
  'open-spot': 'nobody confirmed',
  'no-games': 'no games in this data',
  'no-recent-games': 'no games in 365 days',
  'small-sample': 'not enough games',
}

/** With a pool that the coach changed: what is theirs, and what the record says without them. */
function editedLaneCopy(runway: Runway, median: number | null): [string, string | null] {
  const { starter, record, picked, options, left, level, recorded, changes } = runway
  const first = picked
    ? options === 1
      ? 'option at pick'
      : 'options at pick'
    : changes.practice > 0
      ? practiceLaneCopy(options, changes)
      : recorded.options === 0 && changes.added > 0
        ? `${number(changes.added)} added by you`
        : [
            plural(recorded.options, 'comfort pick'),
            changes.removed > 0 && `, ${number(changes.removed)} removed`,
            changes.added > 0 && ` + ${number(changes.added)} yours`,
          ]
            .filter(Boolean)
            .join('')
  // Where the staff makes it milder, that goes before how many are left, which the panel still says.
  if (picked) return [first, isMilder(runway) ? inThisData(recordLevel(runway)) : `${number(left)} left now`]
  if (record === 'new-role') return [first, `record is as ${starter.recordedRole ?? 'another role'}`]
  if (record !== 'known') return [first, SHORT_RECORD[record]]
  const alone = recordLevel(runway)
  return [first, alone === level ? medianCopy(median) : inThisData(alone)]
}

/** The alert without what the coach wrote. */
const inThisData = (level: Level) => `in this data: ${LEVEL_NAMES[level]?.toLowerCase() ?? 'no alert'}`

/** Over a game whose alert is milder for what the coach wrote: "With your changes. In this data: 2, critical." */
export const yoursTitle = (view: Pick<Runway, 'recorded' | 'record'>) =>
  `With your changes. In this data: ${number(view.recorded.options)}, ${LEVEL_NAMES[recordLevel(view)]?.toLowerCase() ?? 'no alert'}.`

/**
 * "7 + 2 to practice": what is to practice apart from everything else, so that they add up to the big number.
 * It fits in the narrowest runway, where a longer line would lose its end. The panel has every part.
 */
const practiceLaneCopy = (options: number, { practice }: Runway['changes']): string =>
  `${options > practice ? `${number(options - practice)} + ` : ''}${number(practice)} to practice`

/**
 * The same in full: the number at the pick, what the pick spent and what went out later. A replay is past and a plan is
 * not. `picker` is who makes the pick when it is not the player of this runway: the pool is still of the player.
 */
export function optionsCopy(
  runway: Runway,
  game: number,
  championName: (id: string) => string,
  { past = true, picker = null }: { past?: boolean; picker?: string | null } = {},
) {
  const { starter, picked, pickedBefore, options, left, lights, edited } = runway
  const player = starter.player ?? ROLE_NAMES[starter.role]
  const none = `no ${edited ? 'champion' : 'comfort pick'} left`
  if (!picked) {
    if (options === 0 && lights.length > 0) return `${player} has ${none} in Game ${game + 1}.`
    return edited
      ? `${player} has ${plural(options, 'champion')} to choose from in Game ${game + 1}: ${sourcesCopy(runway)}.`
      : `${player} has ${plural(options, 'comfort pick')} to choose from in Game ${game + 1}.`
  }
  const name = championName(picked)
  if (pickedBefore !== null) {
    const broken = `${name} was played in Game ${pickedBefore + 1}, so this pick no longer holds.`
    const what = edited ? 'champion' : 'comfort pick'
    return lights.length === 0 ? broken : `${broken} ${plural(left, what)} left to replace it.`
  }
  // Without a single light there is nothing to compare the pick with.
  if (lights.length === 0) return `${picker ?? player} ${past ? 'picked' : 'picks'} ${name}.`
  const [has, when] = [past ? 'had' : 'has', picker ? `when ${picker} picks ${name}` : `when picking ${name}`]
  if (options === 0) return `${player} ${has} ${none} ${when}.`
  const comfort = lights.some((light) => light.championId === picked)
  const pool = edited
    ? `${plural(options, 'champion')} to choose from (${sourcesCopy(runway)})`
    : `${plural(options, 'comfort pick')} to choose from`
  const start = `${player} ${has} ${pool} ${when}`
  const later = options - left - (comfort ? 1 : 0)
  const rest = `${left === 0 ? 'none' : number(left)} ${left === 1 ? 'is' : 'are'} left now`
  const outside = comfort ? '' : ', which is not one of them'
  return later > 0
    ? `${start}${outside}. Later turns ${past ? 'took' : 'take'} ${number(later)} more: ${rest}.`
    : `${start}${outside}. ${rest[0]!.toUpperCase()}${rest.slice(1)}.`
}

/** A light for screen readers. */
export function lightCopy(
  name: string,
  state: LightState,
  contested: boolean,
  games: number | null,
  record: RecordStatus,
  coach: { added?: boolean; practice?: boolean; marked?: boolean; note?: string } = {},
): string {
  const from = coach.note ?? (games === null ? outsideCopy(record) : plural(games, 'game'))
  const yours = coach.practice ? 'to practice, added by you' : 'added by you'
  const played = coach.added ? `${yours}${coach.note ? `, ${coach.note}` : ''}` : from
  const mark = coach.marked ? ', highlighted by you' : ''
  const source = coach.added ? `, ${yours}` : ''
  switch (state.kind) {
    case 'available':
      return `${name}, available, ${played}${contested ? ', contested' : ''}${mark}`
    case 'picked':
      return `${name}, picked in this game, ${played}${mark}`
    case 'used':
      return `${name}, played in Game ${state.game + 1}${source}${mark}`
    case 'banned':
      return `${name}, banned in this game${source}${mark}`
  }
}

export function refusalCopy(reason: Refusal, player: string): string {
  switch (reason) {
    case 'played-earlier':
      return 'Played in an earlier game. Choose another champion, or change that pick.'
    case 'already-in-draft':
      return 'Already in this draft. Choose another champion, or remove it first.'
    case 'role-taken':
      return `${player} has already picked. Remove that pick, or choose another role.`
    case 'draft-full':
      return 'No turns left for that team. Remove a pick or a ban, or go to another game.'
    case 'wrong-turn':
      return 'That turn of the draft is for something else. Choose another turn.'
    case 'no-role':
      return 'Choose the role that plays it first.'
  }
}

/** Why a ban that Scout asked for cannot be made in this game. */
export function banRefusedCopy(reason: Refusal, team: string, name: string, game: number): string {
  if (reason === 'draft-full') {
    return `${team} has no bans left in Game ${game + 1}. Remove one, or go to another game.`
  }
  const why =
    reason === 'played-earlier'
      ? 'was played in an earlier game. Change that pick to be able to ban it'
      : 'is already in this draft. Remove it first, or go to another game'
  return `${team} cannot ban ${name} in Game ${game + 1}: it ${why}.`
}

/**
 * The turn that the draft waits for, next to the button that fills it. A pick for the other team goes
 * somewhere else, and that has to be said. Null when it changes a pick, or when nothing is empty.
 */
export function turnCopy(
  next: number | null,
  slot: number | null,
  { firstPick, slots }: GameDraft,
  lineups: Lineups,
): string | null {
  if (next === null || (slot !== null && slots[slot])) return null
  const team = lineups[turnSide(next, firstPick)].name
  const waits = `Next: turn ${next + 1}, ${team} ${TURNS[next]!.kind === 'ban' ? 'bans' : 'picks'}.`
  if (slot === null || slot === next) return waits
  return `${waits} This one goes in turn ${slot + 1}, for ${lineups[turnSide(slot, firstPick)].name}.`
}

/** Where pros pick a champion that nobody here has, with its sample. Empty when nobody did. */
export function prosCopy(role: Role, { picks = [], allPicks = [] }: ProPicks, windowDays: number): string {
  const at = ROLES.indexOf(role)
  const total = (counts: number[]) => counts.reduce((sum, count) => sum + count, 0)
  const [counts, when] = picks[at]
    ? [picks, `in the last ${windowDays} days`]
    : [allPicks, 'since the data starts']
  if (!counts[at]) return ''
  return `Pros picked it as ${ROLE_NAMES[role]} ${number(counts[at])} of ${number(total(counts))} times ${when}.`
}

/** What an action costs the runway that makes it, said before deciding. */
export function costCopy(
  action: Action,
  costs: Cost[],
  game: number,
  last: number,
  name: string,
  /** Null while nobody has said who would play it. */
  picker: Runway | null,
) {
  if (action.kind === 'ban') {
    // Of a pool that the coach changed, what goes can be one of theirs.
    const what = costs.length > 0 && costs.every(({ edited }) => edited) ? 'an option' : 'a comfort pick'
    return costs.length > 0
      ? `Banning ${name} takes ${what} away in Game ${game + 1} only.`
      : `Banning ${name} takes no comfort pick away in Game ${game + 1}.`
  }
  const role = ROLE_NAMES[action.role!]
  if (game === last) return `Game ${game + 1} is the last one: playing ${name} costs nothing later.`
  if (!picker || picker.lights.length === 0) {
    return `What playing ${name} costs ${role} later is unknown: its runway has no games to count.`
  }
  const next = costs.find(
    (cost) => cost.side === action.side && cost.role === action.role && cost.game === game + 1,
  )
  const what = picker.edited ? 'option' : 'comfort pick'
  return next
    ? `Playing ${name} now leaves ${role} with ${plural(next.to, what)} for Game ${game + 2}.`
    : `Playing ${name} now does not change ${role}'s ${what}s for Game ${game + 2}.`
}

export interface CostLine {
  key: string
  side: Side
  runway: string
  change: string
  alert: { level: 'low' | 'critical'; text: string } | null
}

/**
 * What an action takes away, apart from what it gives back. One line per runway and stretch of
 * games, with the numbers of the first one.
 */
export function costLines(costs: Cost[], last: number): Record<'lost' | 'regained', CostLine[]> {
  const loses = (cost: Cost) => cost.to < cost.from
  const stretches: Cost[][] = []
  for (const cost of costs) {
    const stretch = stretches.at(-1)
    const before = stretch?.at(-1)
    const goesOn =
      before?.side === cost.side &&
      before.role === cost.role &&
      before.game === cost.game - 1 &&
      loses(before) === loses(cost)
    if (goesOn) stretch!.push(cost)
    else stretches.push([cost])
  }
  const line = (stretch: Cost[]): CostLine => {
    const { side, role, player, from, to, game } = stretch[0]!
    const end = stretch.at(-1)!.game
    const until = end === last ? '' : ` until Game ${end + 1}`
    const when = end === game ? `in Game ${game + 1}` : `from Game ${game + 1}${until}`
    const turn = stretch.find(
      (cost) =>
        loses(cost) &&
        cost.level !== cost.levelBefore &&
        (cost.level === 'low' || cost.level === 'critical'),
    )
    return {
      key: `${side}-${role}-${game}`,
      side,
      runway: `${ROLE_NAMES[role]} ${player ?? ''}`,
      change: `${from} to ${to} ${when}`,
      alert: turn
        ? {
            level: turn.level as 'low' | 'critical',
            text: `${LEVEL_NAMES[turn.level]} in Game ${turn.game + 1}`,
          }
        : null,
    }
  }
  return {
    lost: stretches.filter((stretch) => loses(stretch[0]!)).map(line),
    regained: stretches.filter((stretch) => !loses(stretch[0]!)).map(line),
  }
}

export interface PainCopy {
  intro: string
  lines: { key: string; side: Side; runway: string; change: string }[]
  /** Which team moves further down the curve. It compares, it does not explain. */
  summary: string
  source: string
}

/**
 * What the runway curve says of both teams with a contested champion and without it: the chance
 * of a comfort pick before and after, with the picks behind each one.
 */
export function painCopy({ losses, total, hurtsMore }: Pain, lineups: Lineups, name: string): PainCopy | null {
  const lines = SIDES.flatMap((side) =>
    losses[side].map(({ runway, added, now, without, drop }) => {
      const { role, player } = runway.starter
      const { left } = runway.recorded
      const before = beforeCopy(runway.starter)
      const where = before === null ? 'left' : `left in this data, ${before}`
      return {
        key: `${side}-${role}`,
        side,
        runway: `${ROLE_NAMES[role]} ${player ?? ''}`,
        change:
          added
            ? 'on your list, so it has no percentage'
            : drop === null || !now || !without
              ? 'not enough games to give a chance'
              : left === 1
                ? `${percent(now.rate)} with 1 ${where} (${number(now.picks)} picks), and it is the last one`
              : drop === 0
                ? `stays at ${percent(now.rate)} with ${left} or ${left - 1} ${where} (${number(now.picks)} picks)`
                : `${percent(now.rate)} with ${left} ${where} (${number(now.picks)} picks), ${percent(without.rate)} with ${left - 1} (${number(without.picks)} picks)`,
      }
    }),
  )
  if (lines.length === 0) return null
  const summary =
    hurtsMore === null
      ? SIDES.some((side) => losses[side].some(({ added }) => added))
        ? 'Nothing to compare: your list has no percentages.'
        : 'Not enough games to compare both teams.'
      : hurtsMore !== 'even'
        ? `The drop is larger for ${lineups[hurtsMore].name}.`
        : total.us === 0 && total.them === 0
          ? 'No drop for either team.'
          : 'The drop is the same for both teams.'
  return {
    intro: `Chance of picking a comfort champion, now and if ${name} leaves this game:`,
    lines,
    summary,
    source: 'Each chance is the share of past pro picks with that many left. It describes them, not a cause.',
  }
}
