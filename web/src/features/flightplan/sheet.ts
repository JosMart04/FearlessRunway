import type { Coverage, Planner } from '../../data/planner.ts'
import type { Count, Scout, TeamReport, Tendency } from '../../data/scout.ts'
import { chanceAt } from '../../engine/curve.ts'
import { slotsOf } from '../../engine/draft.ts'
import { conflicts } from '../../engine/editing.ts'
import { lookAhead, referenceOf, type Ahead } from '../../engine/lookahead.ts'
import { cellsOf } from '../../engine/one-role.ts'
import { practiceOf } from '../../engine/practice.ts'
import { hasList, isStillUnknown, levelOf, type Level, type RecordStatus, type Runway } from '../../engine/runway.ts'
import { countOf, halvesOf, rateOf } from '../../engine/scout.ts'
import { pickerOf, type Origin } from '../../engine/real-opponent.ts'
import { pickSlot, type Series } from '../../engine/series.ts'
import type { Lineups, Role, Side, Starter } from '../../engine/types.ts'
import { isOld, methodCopy } from '../../ui/coverage.ts'
import { date, dayOf, number, percent, plural, ROLE_NAMES } from '../../ui/format.ts'
import { textOf } from '../../ui/glossary.ts'
import { LEVEL_NAMES, sourcesCopy } from '../runway/copy.ts'
import { openInCopy } from '../runway/one-role-copy.ts'
import { sheetPracticeCopy } from '../runway/practice-copy.ts'
import { aheadCopy, earlierCopy, errorCopy, ifCopy, WORD } from '../runway/look-ahead-copy.ts'
import { versionOf, type Plan } from '../runway/plan.ts'
import { noticeCopy, originOf, picksOf, type KnownReplays, type NameOfPick } from '../runway/real-copy.ts'
import { allRunways } from '../runway/wave.ts'
import { banOf, fewGamesCopy, uncheckedCopy } from '../scout/ban-warning.ts'
import {
  about,
  answerCopy,
  assignedCopy,
  byResultCopy,
  changeCopy,
  continuityCopy,
  holdersOf,
  isAssigned,
  leagueCopy,
  luckCaution,
  noTendencyCopy,
  oneOpponentCopy,
  resultsOf,
  rosterCaution,
  sampleParts,
  type NameOf,
} from '../scout/copy.ts'
import { subjectOf, type Subject } from '../scout/subject.ts'

/**
 * Everything on the sheet of the staff, in words. The page and the copy as text come from here, so they
 * cannot say different things. Every number goes with its sample and with the league.
 */
export interface Sheet {
  title: string
  detail: string
  /** Where the plan comes from, when it has the real picks and bans of an opponent. */
  origin: string | null
  teams: SheetTeam[]
  /** What each alert means, with the picks behind each percentage. */
  curve: string
  alerts: { side: Side; who: string; text: string }[]
  tendencies: { title: string; about: string[]; items: SheetTendency[] } | null
  /** Planned picks of ours that the opponent bans more than the league, or that nobody could check. */
  plannedBans: string[]
  /**
   * Which runways would fall short in the games to come, by Look ahead and never by the plan: what the alerts
   * already say is not here. Null where nobody would.
   */
  outlook: { title: string; items: { side: Side; who: string; text: string }[] } | null
  /** What the coach marked to practice for our players, one line each. Empty when there is nothing. */
  practice: { who: string; champions: string[] }[]
  /** The last game used and what the numbers of the games to come are. Null where there are none. */
  ahead: string | null
  /** Comfort picks of ours that the opponent bans more than the league, and are not a tendency above. */
  theyMayBan: string | null
  notes: string
  terms: string
}

export interface SheetTeam {
  side: Side
  name: string
  rows: SheetRow[]
  /** The planned bans of each game. */
  bans: string[][]
  /** Those of them that are not possible: the champion was already played in an earlier game. */
  brokenBans: string[][]
}

export interface SheetRow {
  role: Role
  player: string
  pool: string
  league: string
  /** Who really made the picks of this row, when it was not the player that it is about. */
  thatDay: string | null
  /** Which champions usually go before the others. Null with old data, where nothing tells. */
  earlier: string | null
  cells: SheetCell[]
}

export interface SheetCell {
  /** Comfort picks to choose from. A dash when there is nothing to count. */
  options: string
  /** "about 8", or "usually 5", in a game to come without everything before it planned. */
  ahead: string | null
  alert: string | null
  level: Level
  pick: string | null
  /** The planned pick was already played in an earlier game. */
  broken: boolean
}

export interface SheetTendency {
  title: string
  sample: string
  /** What to know before trusting it. */
  asides: string[]
}

/** On paper there is room for three. */
const TENDENCIES = 3
/** Of one player, and the copy as text has the rest. With more, the sheet would not be one page. */
const PRACTICE = 4

const list = new Intl.ListFormat('en-US')
const NO_RECORD: Partial<Record<RecordStatus, string>> = {
  'open-spot': 'Nobody confirmed',
  'no-games': 'No games in this data',
  'no-recent-games': 'No games in this data in the last 365 days',
}

/** What a player can take, where it comes from, and out of how many games. */
export function poolCopy({ starter, record, edited, lights }: Runway, start: Runway, coverage: Coverage): string {
  const { windowGames, recordedGames, recordedRole, lastPlayed } = starter
  const last = windowGames > 0 && isOld(lastPlayed, coverage) ? `, last on ${date(lastPlayed!)}` : ''
  const { added, practice, removed } = start.changes
  // What is to practice says nothing of why there is no record: both go.
  const isUnknown = removed === 0 && isStillUnknown(start)
  if (edited && !isUnknown) {
    const sources = sourcesCopy(start)
    const isPracticeAlone = practice > 0 && added + removed === 0
    const games = windowGames > 0 && record !== 'new-role' ? `, ${plural(windowGames, 'game')}${last}` : ''
    // The parts are the whole number: on paper it is not said twice.
    return `${isPracticeAlone ? `${sources[0]!.toUpperCase()}${sources.slice(1)}` : `${plural(start.options, 'champion')}: ${sources}`}${games}`
  }
  const also = isUnknown ? `, ${number(practice)} to practice` : ''
  if (record === 'new-role') return `New role: ${plural(recordedGames, 'game')}, usually as ${recordedRole ?? 'another role'}${also}`
  const missing = NO_RECORD[record]
  if (missing) return `${missing}${also}`
  const only = record === 'small-sample' ? 'only ' : ''
  return `${plural(lights.length, 'comfort pick')}, ${only}${plural(windowGames, 'game')}${last}`
}

/** "Game 4", "Games 4 and 5" or "Games 2 to 5". */
const gamesCopy = (first: number, last: number) =>
  first === last ? `Game ${first}` : `Games ${first} ${last === first + 1 ? 'and' : 'to'} ${last}`

/** One sentence per level. Games in a row with the same number are said once. */
function alertCopy(views: Runway[]): string | null {
  const sentences = (['low', 'critical'] as const).flatMap((level) => {
    const stretches: { first: number; last: number; left: number }[] = []
    views.forEach((view, index) => {
      if (view.level !== level) return
      const before = stretches.at(-1)
      if (before?.last === index && before.left === view.options) before.last = index + 1
      else stretches.push({ first: index + 1, last: index + 1, left: view.options })
    })
    const parts = stretches.map(({ first, last, left }) => `in ${gamesCopy(first, last)} with ${number(left)} left`)
    if (parts.length === 0) return []
    const said = parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}`
    return [`${level === 'low' ? 'Low' : 'Critical'} ${said}.`]
  })
  return sentences.length === 0 ? null : sentences.join(' ')
}

/**
 * "about 4 by Game 3 and 2 by Game 5": the first game where the runway would be low, and critical, if the
 * plan alone does not already leave it like that.
 */
function outlookCopy(views: Runway[], ahead: (Ahead | null)[]): string | null {
  const levels = views.map(({ record, starter }, game) => {
    const then = ahead[game]
    return then ? levelOf(then.left, record, hasList(starter)) : null
  })
  const low = levels.findIndex((level, game) => level !== null && isShort(level) && !isShort(views[game]!.level))
  const critical = levels.findIndex((level, game) => level === 'critical' && views[game]!.level !== 'critical')
  const games = [...new Set([low, critical])].filter((game) => game >= 0).toSorted((a, b) => a - b)
  if (games.length === 0) return null
  return `${WORD[ahead[games[0]!]!.method]} ${games.map((game) => `${number(ahead[game]!.left)} by Game ${game + 1}`).join(' and ')}`
}

const isShort = (level: Level) => level === 'low' || level === 'critical'

function tendencyOf(
  tendency: Tendency,
  { team }: Subject,
  scout: Scout,
  nameOf: NameOf,
): SheetTendency {
  const count = countOf(tendency)
  const [first, second] = halvesOf(tendency, team.firstHalf)
  const change = changeCopy(tendency.change)
  const results = resultsOf(tendency, team.name, scout)
  return {
    title: answerCopy(team.name, tendency, count, nameOf),
    sample: `${number(count[0])} ${textOf(sampleParts(tendency.kind, count[1]))}. ${leagueCopy(tendency.league)}.`,
    asides: [
      results && assignedCopy(tendency, results, scout.rule),
      results && byResultCopy(results).map(({ when, team: count, league }) => `${when}: ${count}. ${league}.`).join(' '),
      tendency.strength === 'strong' ? null : 'Weaker signal: it can be luck.',
      change &&
        `${change}: ${percent(rateOf(first))}, ${first[0]} of ${first[1]}, then ${percent(rateOf(second))}, ${second[0]} of ${second[1]}.`,
      oneOpponentCopy(tendency, team, scout)?.concat('.') ?? null,
    ].filter((one): one is string => typeof one === 'string'),
  }
}

/** The ones with room on paper. The side and the order only when the team repeats nothing else. */
function tendenciesShown(team: TeamReport): Tendency[] {
  const rank = ({ strength }: Tendency) => (strength === 'strong' ? 0 : 1)
  const passed = team.tendencies.filter(({ strength }) => strength !== null)
  const own = passed.filter((one) => !isAssigned(one))
  return (own.length > 0 ? own : passed).toSorted((a, b) => rank(a) - rank(b)).slice(0, TENDENCIES)
}

/** Up to three of the opponent: the strong ones first, and never more than there are. */
function tendenciesOf(scout: Scout, lineups: Lineups, plan: Plan, nameOf: NameOf): Sheet['tendencies'] {
  const subject = subjectOf('them', scout, lineups, plan.teams)
  const { team } = subject
  const items = tendenciesShown(team)
  const nothing = items.length === 0 ? noTendencyCopy(team, scout) : null
  const games = team.games.length > 0 ? ` in ${plural(team.games.length, 'game')} of the ${scout.league}` : ''
  return {
    title: `What ${team.name} repeated${games}`,
    about: nothing
      ? [`${nothing.title} ${nothing.detail}`]
      : [
          continuityCopy(team, scout).title,
          rosterCaution(team),
          luckCaution(team),
          `${number(scout.patterns)} patterns checked, ${number(team.strong.passed)} passed as strong. By luck alone, ${about(team.strong.byChance)} would.`,
        ].filter((one) => one !== null),
    items: items.map((one) => tendencyOf(one, subject, scout, nameOf)),
  }
}

/** How often a champion was banned, next to the league. Both halves when they differ. */
function banLine(who: string, ban: Tendency, { firstHalf }: TeamReport): string {
  const pair = ([times, total]: Count) => `${number(times)} of ${number(total)}`
  const rate = (count: Count) => `${percent(rateOf(count))} of ${number(count[1])}`
  if (!ban.change) return `${who} ${pair(countOf(ban))}. League ${rate(ban.league)}.`
  const [first, second] = halvesOf(ban, firstHalf)
  const [before, after] = ban.leagueHalves
  return `${who} ${pair(first)}, then ${pair(second)}. League ${rate(before)}, then ${rate(after)}.`
}

/** With more, it would not be a line. */
const MAY_BAN = 3

/** By the rule of Scout: over the league, whatever the halves. The halves are said when they differ. */
function mayBanOf(scout: Scout, lineups: Lineups, plan: Plan, nameOf: NameOf, planned: ReadonlySet<string>): string | null {
  const { team, reader } = subjectOf('them', scout, lineups, plan.teams)
  if (team.games.length < scout.rule.games) return null
  const said = new Set(tendenciesShown(team).map(({ kind, subject }) => `${kind} ${subject}`))
  const lines = team.bans.flatMap((ban) => {
    const [holder] = holdersOf(ban.subject, reader)
    if (!holder || planned.has(ban.subject) || said.has(`${ban.kind} ${ban.subject}`)) return []
    return [banLine(`${nameOf(ban.subject)} (${holder.player})`, ban, team)]
  })
  return lines.length === 0 ? null : lines.slice(0, MAY_BAN).join(' ')
}

/**
 * What the opponent does with each pick that is planned for us, in the order of the games. When that could
 * not be checked it says so: an empty list would look like nobody bans them.
 */
function plannedBansOf(scout: Scout | null, plan: Plan, lineups: Lineups, picks: OurPick[], nameOf: NameOf): string[] {
  if (picks.length === 0) return []
  if (!scout) return [uncheckedCopy(lineups.them.name)]
  const { them } = plan.teams
  const found = picks.flatMap(({ championId, game, player }) => {
    const ban = banOf(scout, them, championId)
    return ban ? [banLine(`${nameOf(championId)} (${player}, Game ${game + 1})`, ban, scout.teams[them]!)] : []
  })
  const few = fewGamesCopy(scout, them)
  return found.length === 0 && few !== null ? [few] : found
}

interface OurPick {
  championId: string
  game: number
  player: string
}

/** The bans of a team in each game. `playedIn` is the earlier game that makes one impossible. */
function bansOf(series: Series, side: Side, nameOf: NameOf): { name: string; playedIn: number | null }[][] {
  const broken = conflicts(series)
  return series.games.map(({ firstPick, slots }, game) =>
    slotsOf('ban', side, firstPick).flatMap((slot) => {
      const placement = slots[slot]
      if (!placement) return []
      const conflict = broken.find((one) => one.game === game && one.slot === slot)
      return [{ name: nameOf(placement.championId), playedIn: conflict?.playedIn ?? null }]
    }),
  )
}

const noLongerHolds = (name: string, game: number, playedIn: number) =>
  `${name} in Game ${game + 1} no longer holds: played in Game ${playedIn + 1}.`

/** Marked to practice, for our five: nobody plans here what the opponent practices. */
function practicedOf(series: Series, lineups: Lineups, planner: Planner, nameOf: NameOf, who: NameOfPick): Sheet['practice'] {
  return lineups.us.starters.flatMap((starter) => {
    const { role, player } = starter
    if (!starter.lights.some((light) => light.practice)) return []
    const list = practiceOf({ series, lineups, champions: planner.champions, side: 'us', role })
    if (!list) return []
    const marked = [...list.shown, ...list.marked].filter(({ isMarked }) => isMarked)
    const seat = { side: 'us', role } as const
    const openIn = (championId: string) =>
      openInCopy({ championId, side: 'us', cells: cellsOf(series, seat, championId, true) }, series, lineups, role, who, true)
    return [
      {
        who: `${ROLE_NAMES[role]} ${player ?? '(open spot)'}`,
        champions: marked.map((one) => sheetPracticeCopy(one, nameOf(one.championId), list.total, openIn(one.championId))),
      },
    ]
  })
}

/** "picks by Dhokla on May 24", or which of them if the coach has changed others. */
function thatDayCopy(origin: Origin, series: Series, lineups: Lineups, side: Side, role: Role): string | null {
  if (origin === null || origin === 'unknown') return null
  const picks = series.games.flatMap(({ firstPick, firstPickAssumed, slots }, game) =>
    pickSlot({ firstPick, firstPickAssumed, slots }, side, role) === null
      ? []
      : [{ game, by: pickerOf(origin, series, lineups, { game, side, role }).thatDay }],
  )
  const real = picks.filter(({ by }) => by !== null)
  if (real.length === 0) return null
  const which = real.length === picks.length ? 'picks' : `Game ${list.format(real.map(({ game }) => String(game + 1)))}`
  return `${which} by ${real[0]!.by} on ${dayOf(origin.day)}`
}

/** What fits on paper of a list to practice. */
export const onPaper = (champions: string[]): string =>
  champions.length <= PRACTICE
    ? `${champions.join(', ')}.`
    : `${champions.slice(0, PRACTICE).join(', ')}, and ${champions.length - PRACTICE} more.`

export const PRACTICE_TITLE = 'To practice'
export const PRACTICE_SCOPE =
  'Marked by the coach: in which games of this plan each one is open, and its picks by pros in that role, last 365 days.'

interface Source {
  plan: Plan
  lineups: Lineups
  planner: Planner
  /** Null while it is not here, or if it could not be loaded. */
  scout: Scout | null
  replays?: KnownReplays
  invented?: boolean
}

const NO_REPLAYS: KnownReplays = { kind: 'ready', series: [] }

export function sheetOf({ plan, lineups, planner, scout, replays = NO_REPLAYS, invented = false }: Source): Sheet {
  const { series } = plan
  const origin = originOf(plan, replays)
  const who = picksOf(origin, series, lineups)
  const notice = origin && noticeCopy({ plan, lineups, replays, invented })
  const names = new Map(planner.champions.map(({ id, name }) => [id, name]))
  const nameOf: NameOf = (id) => names.get(id) ?? 'an unknown champion'
  const views = allRunways(series, lineups)
  const empty = allRunways({ ...series, games: series.games.map((game) => ({ ...game, slots: game.slots.map(() => null) })) }, lineups)[0]!
  const sides = ['us', 'them'] as const
  const reference = referenceOf(planner)
  const picks = views.flatMap((game, index) =>
    game.us.flatMap(({ picked, pickedBefore, starter }): OurPick[] =>
      picked && pickedBefore === null
        ? [{ championId: picked, game: index, player: starter.player ?? ROLE_NAMES[starter.role] }]
        : [],
    ),
  )
  const planned = new Set(picks.map(({ championId }) => championId))
  const aheadOf = (side: Side, index: number) =>
    planner.lookAhead ? lookAhead(reference, series, views.map((game) => game[side][index]!)) : []
  const bans = { us: bansOf(series, 'us', nameOf), them: bansOf(series, 'them', nameOf) }

  const teams = sides.map((side): SheetTeam => ({
    side,
    name: lineups[side].name,
    rows: lineups[side].starters.map(({ role, player }, index): SheetRow => {
      const { players, medianLights } = planner.baselines[role]
      const lane = views.map((game) => game[side][index]!)
      const ahead = aheadOf(side, index)
      return {
        role,
        player: player ?? 'Open spot',
        pool: poolCopy(views[0]![side][index]!, empty[side][index]!, planner.coverage),
        thatDay: side === 'them' ? thatDayCopy(origin, series, lineups, side, role) : null,
        league: medianLights === null ? 'No league median' : `Median ${medianLights}, ${plural(players, 'player')}`,
        earlier: earlierCopy(planner, lineups[side].starters[index]!, nameOf),
        cells: lane.map((view, game): SheetCell => {
          const then = ahead[game]
          return {
            options: view.lights.length === 0 ? '–' : number(view.options),
            ahead: then ? aheadCopy(then) : null,
            alert: LEVEL_NAMES[view.level],
            level: view.level,
            pick: view.picked && nameOf(view.picked),
            broken: view.pickedBefore !== null,
          }
        }),
      }
    }),
    bans: bans[side].map((game) => game.map(({ name }) => name)),
    brokenBans: bans[side].map((game) => game.flatMap(({ name, playedIn }) => (playedIn === null ? [] : [name]))),
  }))

  const whoOf = ({ role, player }: Starter) => `${ROLE_NAMES[role]} ${player ?? '(open spot)'}`
  const outlook = sides.flatMap((side) =>
    lineups[side].starters.flatMap((starter, index) => {
      const text = outlookCopy(views.map((game) => game[side][index]!), aheadOf(side, index))
      return text === null ? [] : [{ side, who: whoOf(starter), text }]
    }),
  )
  const alerts = sides.flatMap((side) => {
    const ofRunways = lineups[side].starters.flatMap((starter, index) => {
      const lane = views.map((game) => game[side][index]!)
      const who = whoOf(starter)
      const broken = lane.flatMap(({ picked, pickedBefore }, game) =>
        picked && pickedBefore !== null
          ? [noLongerHolds(nameOf(picked), game, pickedBefore)]
          : [],
      )
      const text = [alertCopy(lane), ...broken].filter((one) => one !== null).join(' ')
      return text === '' ? [] : [{ side, who, text }]
    })
    const ofBans = bans[side].flatMap((names, game) =>
      names.flatMap(({ name, playedIn }) => (playedIn === null ? [] : [noLongerHolds(name, game, playedIn)])),
    )
    return ofBans.length === 0 ? ofRunways : [...ofRunways, { side, who: 'bans', text: ofBans.join(' ') }]
  })

  const hasAhead = teams.some(({ rows }) => rows.some(({ cells }) => cells.some(({ ahead }) => ahead !== null)))
  const chances = [4, 3, 2, 1].flatMap((left) => {
    const chance = chanceAt(planner.curve, left)
    return chance ? [`${percent(chance.rate)} with ${left} (${number(chance.picks)} picks)`] : []
  })
  const isEdited = sides.some((side) => views[0]![side].some((view) => view.edited))
  const lit = sides.flatMap((side) => lineups[side].starters.flatMap(({ lights }) => lights.filter((light) => light.added)))
  const yours = [
    lit.some((light) => !light.practice) && 'added',
    lit.some((light) => light.practice) && 'marked to practice',
  ].filter((one) => one !== false)
  const best = series.format === 'bo5' ? 'Best of 5' : 'Best of 3'

  return {
    title: `${lineups.us.name} against ${lineups.them.name}`,
    detail: `${best}${plan.twin ? `, Plan ${versionOf(plan).toUpperCase()}` : ''}. Comfort picks counted for ${date(planner.referenceDate)}, from ${list.format(planner.leagues)}. Last game used: ${date(planner.coverage.days[1])}.`,
    origin: notice && [notice.title, notice.short ?? notice.detail].filter(Boolean).join(' '),
    teams,
    curve: `How often pros picked a comfort champion with that many left: ${chances.join(', ')}. With 0, none is left.${
      isEdited ? ' These percentages describe the pools in this data, before your changes.' : ''
    }`,
    alerts,
    tendencies: scout && tendenciesOf(scout, lineups, plan, nameOf),
    plannedBans: plannedBansOf(scout, plan, lineups, picks, nameOf),
    practice: practicedOf(series, lineups, planner, nameOf, who),
    outlook: outlook.length > 0 ? { title: ifCopy(planner), items: outlook } : null,
    ahead: hasAhead ? [methodCopy(planner), errorCopy(planner)].filter(Boolean).join(' ') : null,
    theyMayBan: scout && mayBanOf(scout, lineups, plan, nameOf, planned),
    notes: plan.notes ?? '',
    terms: `A comfort pick is a champion the player used in ${planner.comfortGames} or more pro games in the ${planner.windowDays} days before. The number of each game is how many are left when the role picks, or after the planned picks and bans if it has none. Low is 3 or 4, critical 0 to 2.${
      yours.length > 0
        ? ` Champions that you ${yours.join(' or ')} count too, and are not comfort picks in this data.`
        : ''
    } These are counts of what happened, not a chance of winning.`,
  }
}

/** The same sheet to paste in a chat or a document. */
export function sheetText(sheet: Sheet): string {
  const { title, detail, origin, teams, curve, alerts, practice, outlook, tendencies, plannedBans, ahead, theyMayBan, notes, terms } = sheet
  const lines = [`STAFF SHEET: ${title}`, detail, ...(origin ? [origin] : [])]
  const part = (name: string, ...content: string[]) => lines.push('', name.toUpperCase(), ...content)
  if (notes) part('Staff notes', notes)
  for (const { name, rows, bans, brokenBans } of teams) {
    part(name)
    for (const { role, player, pool, league, thatDay, earlier, cells } of rows) {
      lines.push(`${ROLE_NAMES[role]} ${player}${thatDay ? ` (${thatDay})` : ''}: ${pool}. League: ${lower(league)}.`)
      const games = cells.map(({ options, ahead: then, alert, pick, broken }, game) => {
        const marks = [then, alert?.toLowerCase(), pick && `picks ${pick}`, broken && 'no longer possible'].filter(Boolean)
        return `G${game + 1} ${options === '–' ? 'not known' : options}${marks.length > 0 ? ` (${marks.join(', ')})` : ''}`
      })
      lines.push(`  ${games.join(' | ')}`)
      if (earlier) lines.push(`  ${earlier}.`)
    }
    const planned = bans.flatMap((names, game) => {
      const said = names.map((ban) => (brokenBans[game]!.includes(ban) ? `${ban} (no longer possible)` : ban))
      return said.length > 0 ? [`G${game + 1} ${said.join(', ')}`] : []
    })
    lines.push(`Bans: ${planned.length > 0 ? planned.join(' | ') : 'none planned'}`)
  }
  part('Alerts', alertsScope(sheet), ...alerts.map(({ side, who, text }) => `${teamName(teams, side)} ${who}: ${text}`), curve)
  if (practice.length > 0) {
    part(PRACTICE_TITLE, PRACTICE_SCOPE, ...practice.map(({ who, champions }) => `- ${who}: ${champions.join(', ')}.`))
  }
  if (outlook ?? ahead) {
    part(
      'Look ahead',
      ...(outlook ? [outlook.title, ...outlook.items.map(({ side, who, text }) => `- ${teamName(teams, side)} ${who}, ${text}`)] : []),
      ...(ahead ? [ahead] : []),
    )
  }
  if (tendencies) {
    part(
      tendencies.title,
      ...tendencies.items.map(({ title: what, sample, asides }) => `- ${[what, sample, ...asides].join(' ')}`),
      ...tendencies.about,
    )
  }
  if (plannedBans.length > 0) part(plannedBansTitle(sheet), ...plannedBans)
  if (theyMayBan) part(mayBanTitle(sheet), theyMayBan)
  lines.push('', terms, 'Match data provided by GRID. Made with FearlessRunway, which is not endorsed by Riot Games.')
  return `${lines.join('\n')}\n`
}

/** What the alerts count. Next to what would be left in the games to come, it has to be said. */
export const alertsScope = ({ alerts }: Sheet) =>
  `Counting only the picks and bans already planned${alerts.length > 0 ? ':' : ', no runway falls to 4 or fewer.'}`

/** The same over the lines on the page and in the text. */
export const plannedBansTitle = ({ teams }: Sheet) => `Our planned picks that ${teamName(teams, 'them')} tended to ban`

export const mayBanTitle = ({ teams }: Sheet) => `Our comfort picks that ${teamName(teams, 'them')} tended to ban`

const lower = (text: string) => text[0]!.toLowerCase() + text.slice(1)
const teamName = (teams: SheetTeam[], side: Side) => teams.find((team) => team.side === side)!.name
