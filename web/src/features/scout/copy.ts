import type {
  Count,
  Counted,
  Objective,
  ObjectiveName,
  Pattern,
  Scout,
  TeamReport,
  Tendency,
} from '../../data/scout.ts'
import { halvesOf, mainOpponent, rateOf, type Spread, type Stage } from '../../engine/scout.ts'
import { shortestOf } from '../../engine/headline.ts'
import { afterResult, goesWithResult, type Assigned, type ByResult } from '../../engine/selection.ts'
import type { Runway } from '../../engine/runway.ts'
import type { Chance } from '../../engine/curve.ts'
import type { SqueezedRunway, SqueezeReport } from '../../engine/squeeze.ts'
import { ROLES, type Role, type Starter, type Team } from '../../engine/types.ts'
import { placeOf } from '../../engine/vision.ts'
import { dayOf, number, percent, plural, ROLE_NAMES } from '../../ui/format.ts'
import type { Part, TermId } from '../../ui/glossary.ts'
import { BASIS, beforeCopy, othersCopy, sourcesCopy } from '../runway/copy.ts'

export type NameOf = (championId: string) => string

export const OBJECTIVES: Record<ObjectiveName, string> = {
  dragon: 'dragon',
  void_grub: 'Void Grubs',
  rift_herald: 'Rift Herald',
}

export const STAGES = ['Game 1', 'Game 2', 'Games 3 to 5'] as const

const roleTerm = (role: string): Part => ({ term: role as Role, text: role })
const list = new Intl.ListFormat('en-US')

/** What the team does, without its name: "Bans Seraphine". */
export function patternParts({ kind, subject }: Pattern, nameOf: NameOf): Part[] {
  switch (kind) {
    case 'side':
      return ['Ends up on ', { term: subject as TermId, text: `${subject} side` }]
    case 'order':
      return ['Ends up ', { term: subject as TermId, text: `picking ${subject}` }]
    case 'first_pick':
      return [{ term: 'first-pick', text: 'First pick' }, ' goes to ', roleTerm(subject)]
    case 'last_pick':
      return [{ term: 'last-pick', text: 'Last pick' }, ' goes to ', roleTerm(subject)]
    case 'ban':
      return [{ term: 'ban', text: 'Bans' }, ` ${nameOf(subject)}`]
    case 'ban_role':
      return ['Two or more ', { term: 'ban', text: 'bans' }, ' on ', roleTerm(subject), ' champions']
    case 'objective':
      return ['Takes the first ', objectiveTerm(subject as ObjectiveName)]
  }
}

export const objectiveTerm = (objective: ObjectiveName): Part => ({
  term: objective,
  text: OBJECTIVES[objective],
})

/**
 * The same as a sentence about the team, to answer a question with it. It is what they did in the games that were
 * counted: with other players or another staff, nobody knows if they still do.
 */
export function answerCopy(team: string, { kind, subject }: Tendency, count: Count, nameOf: NameOf): string {
  const often = `${percent(rateOf(count))} of the time.`
  switch (kind) {
    case 'side':
      return `${team} ended up on ${subject} side ${often}`
    case 'order':
      return `${team} ended up picking ${subject} ${often}`
    case 'first_pick':
      return `${team}'s first pick went to ${subject} ${often}`
    case 'last_pick':
      return `${team}'s last pick went to ${subject} ${often}`
    case 'ban':
      return `${team} banned ${nameOf(subject)} ${often}`
    case 'ban_role':
      return `${team} spent two or more bans on ${subject} champions ${often}`
    case 'objective':
      return `${team} took the first ${OBJECTIVES[subject as ObjectiveName]} ${often}`
  }
}

/**
 * The side and the draft order of a game are not only up to the team, and they change with who won the
 * game before. They keep their label, but they go after everything else and never answer the question.
 */
export const isAssigned = ({ kind }: Pattern): boolean => kind === 'side' || kind === 'order'

export const assignedLast = <T extends Pattern>(patterns: T[]): T[] => [
  ...patterns.filter((one) => !isAssigned(one)),
  ...patterns.filter(isAssigned),
]

const ASSIGNED: Partial<Record<Pattern['kind'], string>> = { side: 'the side', order: 'the draft order' }

type Results = ReturnType<typeof afterResult>

/** What a team had in Game 1, after a win and after a loss. Null for what does not depend on them. */
export function resultsOf(tendency: Pattern, name: string, { opponents, teams, selection }: Scout): Results | null {
  const team = opponents.findIndex(({ lineup }) => lineup !== null && teams[lineup]!.name === name)
  return isAssigned(tendency) && team >= 0 ? afterResult(selection, team, tendency.subject as Assigned) : null
}

/** Next to the label. It says what happens, and not why. Null when the counts do not tell it. */
export const assignedCopy = ({ kind }: Pattern, results: Results, rule: Scout['rule']): string | null =>
  ASSIGNED[kind] && goesWithResult(results, rule)
    ? `In these games, ${ASSIGNED[kind]} changes a lot with the result of the game before.`
    : null

/** The same rate in Game 1, after a win and after a loss, each next to the league. */
export const byResultCopy = (counts: Record<'first' | 'won' | 'lost', ByResult>) =>
  ([
    ['Game 1', counts.first],
    ['After a win', counts.won],
    ['After a loss', counts.lost],
  ] as const).map(([when, { team, league }]) => ({
    when,
    team: pair(team),
    league: league[1] === 0 ? 'League: no games' : `League ${percent(rateOf(league))} of ${number(league[1])}`,
  }))

/** Why there is no strong tendency to answer with. Null when there is one. */
export function noTendencyCopy(team: TeamReport, scout: Scout) {
  const { league, rule, patterns } = scout
  if (team.games.length === 0) {
    return {
      title: `${team.name} has no ${league} games as a team.`,
      detail: 'Its players have a record of their own, below.',
    }
  }
  if (team.games.length < rule.games) {
    return {
      title: 'Not enough games to call anything a habit.',
      detail: `${team.name} has ${plural(team.games.length, 'game')} in the ${league}, and it takes ${rule.games}.`,
    }
  }
  const strong = team.tendencies.filter(({ strength }) => strength === 'strong')
  if (strong.length > 0 && strong.every(isAssigned)) {
    const name = (some: Tendency[]) => list.format(some.map(({ kind }) => ASSIGNED[kind]!))
    const one = strong.length === 1
    const going = strong.filter((tendency) => {
      const results = resultsOf(tendency, team.name, scout)
      return results !== null && goesWithResult(results, rule)
    })
    const who = going.length < strong.length ? name(going) : one ? 'it' : 'they'
    const goes = `, and ${who} ${going.length === 1 ? 'goes' : 'go'} with the result of the game before`
    const where = going.length === 0 ? 'after a win and after a loss' : 'with both'
    return {
      title: `Nothing else ${team.name} repeats stands out clearly.`,
      detail: `Only ${name(strong)} ${one ? 'does' : 'do'}${going.length === 0 ? '' : goes}. ${one ? 'It is' : 'They are'} below, ${where}.`,
    }
  }
  if (team.strong.passed === 0) {
    return {
      title: `Nothing ${team.name} repeats stands out clearly.`,
      detail: `None of the ${patterns} patterns checked in ${plural(team.games.length, 'game')} is clearly above the league.`,
    }
  }
  return null
}

/** The games behind a rate. Bans count only where the champion was still there. */
export function sampleParts(kind: Pattern['kind'], total: number): Part[] {
  return kind === 'ban'
    ? [`of ${plural(total, 'game')} where it was `, { term: 'available', text: 'available' }]
    : [`of ${plural(total, 'game')}`]
}

export const leagueCopy = (league: Count, unit = 'game') =>
  `League ${percent(rateOf(league))} of ${plural(league[1], unit)}`

/** Said in the line itself when both halves of the season were very different. */
export const changeCopy = (change: Tendency['change']) =>
  change === null ? null : change === 'up' ? 'More in the second half' : 'Less in the second half'

/**
 * One line for the closed list of what changed: how many, out of how many, and what luck would give.
 * Null without enough games to compare both halves.
 */
export function changesCopy(team: TeamReport, { rule }: Scout): { title: string; detail: string } | null {
  if (team.games.length < rule.games || team.changes.length + team.changesByChance === 0) return null
  const luck = team.changesByChance
  return {
    title: `${number(team.changes.length)} of ${number(team.changesCompared)} patterns moved ${rule.changePoints} points or more between halves.`,
    detail: `Luck alone would give ${luck === 0 ? 'almost none' : `about ${number(luck)}`}. The ones that moved further from the league go first.`,
  }
}

/** Said in the line itself when most of it was against one opponent. */
export function oneOpponentCopy({ seen }: Counted, { games }: TeamReport, { opponents }: Scout) {
  const main = mainOpponent({ seen }, games)
  return main && `${number(main.times)} of ${number(seen.length)} against ${opponents[main.opponent]!.name}`
}

/**
 * What to know before trusting the answer: nobody of that team is left, or luck alone would give as
 * many. It compares the same whole numbers that the screen shows.
 */
export const rosterCaution = (team: TeamReport): string | null =>
  team.games.length > 0 && remaining(team) === 0
    ? `None of the 5 starters of 2027 finished 2026 with ${team.name}.`
    : null

export function luckCaution({ strong: { passed, byChance } }: TeamReport): string | null {
  if (passed === 0 || passed > byChance) return null
  const luck = passed === byChance ? 'as many as' : 'fewer than'
  return `Only ${plural(passed, 'strong tendency', 'strong tendencies')}, ${luck} luck alone would give.`
}

export const about = (count: number) => (count === 0 ? 'almost none' : `about ${number(count)}`)

/** How many patterns were checked, and how many of these luck would give anyway. */
export function strongLuckParts({ patterns }: Scout, team: TeamReport): Part[] {
  const { passed, byChance } = team.strong
  const listed = team.tendencies.filter(({ strength }) => strength === 'strong').length
  const hidden = passed - listed
  const more = hidden > 0 ? ` The list has two bans at most, so ${number(hidden)} are not in it.` : ''
  return [
    `${number(patterns)} patterns checked, ${number(passed)} passed as `,
    { term: 'strong', text: 'strong' },
    `. By luck alone, ${about(byChance)} would.${more}`,
  ]
}

export function weakLuckCopy(team: TeamReport): string {
  const { passed, byChance } = team.lean
  return `${plural(passed, 'pattern')} above the league, but not clearly. By luck alone, ${about(byChance)} would look like this.`
}

/** Which games the rate leaves out, and why. */
export function excludedCopy({ kind, subject }: Pattern, total: number, games: number, nameOf: NameOf) {
  const out = games - total
  if (out === 0) return `All ${plural(games, 'game')} of the season count.`
  const start = `${number(total)} of ${plural(games, 'game')} count.`
  const others = out === 1 ? 'In the other one' : `In the other ${number(out)}`
  if (kind === 'ban') {
    return `${start} ${others}, ${nameOf(subject)} was already gone: played earlier in the series, or banned by the other team.`
  }
  if (kind === 'objective') return `${start} ${others}, nobody took it.`
  return `${start} ${others}, the record of the draft is incomplete.`
}

/** Where it happened: in one series or all season, against one opponent or everybody. */
export function spreadCopy({ series, opponents, us }: Spread, times: number, name: string): string {
  const where = `${plural(times, 'time')}, in ${number(series)} series against ${plural(opponents, 'opponent')}.`
  return us[1] === 0
    ? `${where} No games against ${name}.`
    : `${where} Against ${name}: ${number(us[0])} of ${plural(us[1], 'game')}.`
}

/** The answer to how the draft changes. Always the same measure, whatever it says. */
export function stageAnswerCopy(team: TeamReport, stages: Stage[], { league, rule }: Scout) {
  const [first, , last] = stages as [Stage, Stage, Stage]
  if (team.games.length === 0) {
    return {
      title: 'Nothing to compare yet.',
      detail: `${team.name} has no ${league} games as a team.`,
    }
  }
  if (last.games.length < rule.championGames || first.comfort[1] === 0 || last.comfort[1] === 0) {
    return {
      title: `Only ${plural(last.games.length, 'game')} from Game 3 on: too few to compare.`,
      detail: `${team.name} would need ${rule.championGames}.`,
    }
  }
  // The first rate is the one of Game 1, which is right under it with its sample. In two lines on a phone, with any font.
  return {
    title: `Comfort picks: ${percent(rateOf(first.comfort))}, then ${percent(rateOf(last.comfort))} from Game\u00a03 on.`,
    detail: null,
  }
}

const pair = (count: Count) => `${number(count[0])} of ${number(count[1])}`

export const stageSampleCopy = (stages: Stage[]) => {
  const [first, , last] = stages as [Stage, Stage, Stage]
  return `${pair(first.comfort)} picks in ${number(first.series)} series, then ${pair(last.comfort)} in ${number(last.series)}.`
}

/** Without its rates where they are right under it, next to the ones of the team. */
export const stageLeagueParts = (first: Count, last: Count, hasRates: boolean): Part[] => [
  { term: 'league', text: 'League' },
  hasRates
    ? `: ${percent(rateOf(first))} of ${number(first[1])} picks to ${percent(rateOf(last))} of ${number(last[1])}.`
    : `: ${number(first[1])} picks, then ${number(last[1])}.`,
]

const sum = (counts: number[]) => counts.reduce((total, count) => total + count, 0)

/** The role a team used most, with the league in that same role. A tie names every role. */
export function commonRoleCopy(counts: number[], league: number[]) {
  const games = sum(counts)
  if (games === 0) return { team: 'No record', league: null }
  const most = Math.max(...counts)
  const roles = ROLES.filter((_, index) => counts[index] === most)
  const share = (role: Role) => percent(rateOf([league[ROLES.indexOf(role)]!, sum(league)]))
  const tie = roles.length > 1
  return {
    team: `${list.format(roles.map((role) => ROLE_NAMES[role]))}, ${most} of ${games}${tie ? ' each' : ''}`,
    league: `${roles.map((role) => (tie ? `${ROLE_NAMES[role]} ${share(role)}` : share(role))).join(', ')} of ${sum(league)}`,
  }
}

export const remaining = (team: TeamReport) =>
  team.starters.filter((starter) => starter.stays).length

export function continuityCopy(team: TeamReport, { league }: Scout) {
  if (team.games.length === 0) {
    return {
      title: `${team.name} is new as a team.`,
      detail: `It has no ${league} games, so there are no team habits to report. These are the players it brings.`,
    }
  }
  return {
    title: `${remaining(team)} of 5 starters remain.`,
    detail: `The habits above are from the ${league}. Players and staff can be others in 2027. These are the players of 2027, each with their own last 365 days on any team.`,
  }
}

/** What each starter has to do with the 2026 team. */
export function starterCopy(
  { stays, games }: TeamReport['starters'][number],
  starter: Starter,
  total: number,
): string {
  if (starter.changed) return 'Changed by you'
  if (starter.player === null) return 'Not confirmed yet'
  const share = games === total ? `all ${number(total)} games` : `${number(games)} of ${number(total)} games`
  if (stays) return `Stays, played ${share}`
  return games > 0 ? `Played ${share}, not the last one` : 'New to the team'
}

/** A strong habit if there is one. Otherwise it says so, with the same calm. */
const objectiveHabit = (team: TeamReport) =>
  team.tendencies.find(({ kind, strength }) => kind === 'objective' && strength === 'strong')

/** The three rates in one line, for when none of them is a habit. */
export const objectivesDetailCopy = (team: TeamReport): string =>
  `${list.format(
    team.objectives.map((one) => `first ${OBJECTIVES[one.objective]} ${pair([one.seen.length, one.seen.length + one.rest.length])} games`),
  ).replace(/^f/, 'F')}. The league is at 50%.`

export function objectivesCopy(team: TeamReport, countOf: (objective: Objective) => Count) {
  const habit = objectiveHabit(team)
  const objective = team.objectives.find((one) => one.objective === habit?.subject)
  if (!objective) return `No first objective was a clear habit of ${team.name}.`
  const name = OBJECTIVES[objective.objective]
  return `${team.name} took the first ${name} ${percent(rateOf(countOf(objective)))} of the time.`
}

export const minuteCopy = ({ averageMinute, leagueAverageMinute }: Objective) =>
  averageMinute === null
    ? 'Too few times for an average minute.'
    : `When they do, at minute ${averageMinute} on average${leagueAverageMinute === null ? '' : ` (league ${leagueAverageMinute})`}.`

export function lightsBannedCopy(team: TeamReport, reader: Team, { rule, league }: Scout, count: number) {
  return count === 0
    ? `${team.name} banned no comfort pick of ${reader.name} ${rule.points} points or more over the league.`
    : `Comfort picks of ${reader.name} that ${team.name} banned in the ${league}, ${rule.points} points or more over the league.`
}

/** Comfort picks of the reader that this team banned more than the league, with who has each one. */
export const bannedLights = (team: TeamReport, reader: Team): { ban: Tendency; holder: Holder }[] =>
  team.bans.flatMap((ban) => {
    const [holder] = holdersOf(ban.subject, reader)
    return holder ? [{ ban, holder }] : []
  })

const rateCopy = (count: Count) => `${percent(rateOf(count))} of ${count[1]}`

/** What to know of a ban besides its rate: that it changed, or that it was mostly against one opponent. */
export function banNotes(ban: Tendency, team: TeamReport, scout: Scout): string[] {
  const [first, second] = halvesOf(ban, team.firstHalf)
  const [before, after] = ban.leagueHalves
  return [
    ban.change && `${changeCopy(ban.change)}: ${rateCopy(first)}, then ${rateCopy(second)}`,
    // The league has a season of its own: without it, a change could be everybody's.
    ban.change && `League: ${rateCopy(before)}, then ${rateCopy(after)}`,
    oneOpponentCopy(ban, team, scout),
  ].filter((note) => note !== null)
}

/** The same for every ban of a list, also when nothing changed. */
export function halvesCopy(ban: Tendency, team: TeamReport, scout: Scout): string {
  const [first, second] = halvesOf(ban, team.firstHalf)
  const [before, after] = ban.leagueHalves
  const opponent = oneOpponentCopy(ban, team, scout)
  return [
    `${ban.change ? `${changeCopy(ban.change)}: ` : ''}${rateCopy(first)}, then ${rateCopy(second)}`,
    `League: ${rateCopy(before)}, then ${rateCopy(after)}`,
    opponent,
  ]
    .filter((note) => note !== null)
    .join('. ')
}

/** One line for the closed map: the place that stands out over the league, or that none does. */
export function visionCopy(team: TeamReport): { title: string; detail: string } | null {
  if (!team.vision) return null
  const { wards, games, square, seen, league } = team.vision
  if (square === null || seen === null || league === null) {
    return {
      title: `No warding spot of ${team.name} stood out over the league.`,
      detail: `${plural(wards, 'Control Ward')} in ${plural(games, 'game')} on the map, compared square by square.`,
    }
  }
  return {
    title: `${team.name} warded one place more than the league: ${placeOf(square)}.`,
    detail: `${perGameCopy(seen / games)} Control Wards per game (${number(seen)} in ${plural(games, 'game')}). League ${perGameCopy(rateOf(league))} (${number(league[0])} in ${number(league[1])}).`,
  }
}

export const perGameCopy = (wards: number) => wards.toFixed(1)

/** Records with records: the lists of the coach are said apart, in `squeezeOthersCopy`. */
export const shortestRival = ({ runways, lists }: SqueezeReport) =>
  shortestOf([...runways, ...lists].map(({ runway }) => runway))

/** What was compared, before the answer. The same as `BASIS`, which goes after a name. */
const ANSWER: Record<keyof typeof BASIS, string> = {
  'every-number': '',
  record: 'In this data, ',
  'enough-games': 'Of those with enough games, ',
}

/** The shortest rival runway of a game. It is a count of what is left, not advice. */
export function squeezeAnswerCopy(
  report: SqueezeReport,
  team: string,
  game: number,
  /** Right under "Which of their runways is shortest?", which has said the rest. */
  isAnswer = false,
): string {
  const { lists, unknown, decided } = report
  const shortest = shortestRival(report)
  if (!shortest) {
    if (decided.length === 0) return `Not enough games in this data to measure ${team}'s runways in Game ${game + 1}.`
    if (unknown.length + lists.length === 0) return `Every ${team} role has picked in Game ${game + 1}.`
    const who = list.format(decided.map(({ starter }) => ROLE_NAMES[starter.role]))
    return `${who} ${decided.length === 1 ? 'has' : 'have'} already picked for ${team} in Game ${game + 1}.`
  }
  const { runway, basis } = shortest
  const count = runway.edited
    ? `${plural(runway.left, 'champion')} (${sourcesCopy(runway)})`
    : plural(runway.left, 'comfort pick')
  const role = ROLE_NAMES[runway.starter.role]
  if (isAnswer) return `${ANSWER[basis]}${role} in Game ${game + 1}: ${count}.`
  const where = `in Game ${game + 1} is ${role}: ${count}.`
  // "In this data in Game 1" would be two places in a row.
  return basis === 'record'
    ? `In this data, ${team}'s shortest runway ${where}`
    : `${team}'s shortest runway${BASIS[basis]} ${where}`
}

/**
 * What the answer leaves out: the numbers that would seem to deny it, where they come from, and who has
 * not picked yet and cannot be measured, when the answer is about the ones who have.
 */
export function squeezeOthersCopy(report: SqueezeReport): string {
  const shortest = shortestRival(report)
  if (shortest) return othersCopy(shortest.others)
  const { decided, unknown, lists } = report
  const not = `${starterList(unknown)} ${unknown.length === 1 ? 'has' : 'have'} not, and there are not enough games to measure ${unknown.length === 1 ? 'it' : 'them'}.`
  return [decided.length > 0 && unknown.length > 0 && not, othersCopy(lists.map(({ runway }) => runway))]
    .filter(Boolean)
    .join(' ')
}

const pros = ({ rate, picks }: Chance, what = 'a comfort champion') =>
  `pros picked ${what} ${percent(rate)} of the time (${number(picks)} picks)`

/** How the chance of a comfort pick moves with one option fewer, with the picks behind each. */
export function squeezeCurveCopy(
  { runway, now, without }: SqueezedRunway,
  /** Right under "Top in Game 1: 7 comfort picks." */
  isAnswer = false,
): string {
  const { record, edited } = runway
  if (record !== 'known' && runway.left > 0) {
    return runway.starter.lights.every((light) => light.added)
      ? 'No percentage: you wrote this pool.'
      : 'No percentage: part of this pool is your list.'
  }
  if (!now || !without) return 'Nothing left to take.'
  const { left } = edited ? runway.recorded : runway
  // The line over it counts the list of the coach too: only without one are they the same.
  if (isAnswer && !edited && left > 1) {
    return now.rate === without.rate
      ? `With ${left} or ${left - 1}, ${pros(now, 'one of them')}: one fewer changes nothing.`
      : `With ${left}, ${pros(now, 'one of them')}. With ${left - 1}, ${percent(without.rate)} (${number(without.picks)}).`
  }
  const text =
    left === 1
      ? `This is the last one. With 1 option, ${pros(now)}.`
      : now.rate === without.rate
        ? `With ${left} options or ${left - 1}, ${pros(now)}: one fewer changes nothing.`
        : `With ${left} options, ${pros(now)}. With ${left - 1}, ${percent(without.rate)} (${number(without.picks)} picks).`
  return edited ? `In this data, ${beforeCopy(runway.starter)}. ${text}` : text
}

/** The games behind a pool, and what the coach did to it. */
export function squeezePoolCopy({ starter, record, edited }: Runway): string {
  const games = `Pool from ${plural(starter.windowGames, 'game')}.`
  if (!edited) return games
  return record === 'known' || record === 'small-sample' ? `${games} You changed it.` : ''
}

/** With pools that the coach changed, "in this data" would be false: a light they removed is still there. */
export const squeezeCostCopy = (costs: Role[], edited = false) =>
  costs.length === 0
    ? `Costs us nothing${edited ? ', counting your changes' : ' in this data'}`
    : `Costs us ${costs.length === 1 ? 'one option' : `${costs.length} options`}: ${costs.map((role) => ROLE_NAMES[role]).join(', ')}`

/** Said right next to "costs us nothing", which could not be claimed for these players. */
export const costUnknownCopy = (runways: Runway[]) =>
  runways.length === 0 ? null : `Not known for ${starterList(runways)}`

/** The roles that have picked, each with who made the pick. */
export const pickerList = (runways: Runway[], who: (role: Role) => string) =>
  list.format(
    runways.map(({ starter: { role, player } }) => {
      const name = who(role)
      // "LYON's Top" already says the role.
      return name === player ? `${ROLE_NAMES[role]} ${player}` : name
    }),
  )

export const starterList = (runways: Runway[]) =>
  list.format(runways.map(({ starter }) => `${ROLE_NAMES[starter.role]} ${starter.player ?? '(open spot)'}`))

export interface Holder {
  role: Role
  player: string
  /** Null when the coach added it. */
  games: number | null
  lastPlayed: string | null
}

/** Who of our starters is comfortable on a champion, the one with more games first. Not who has to practice it. */
export const holdersOf = (championId: string, us: Team): Holder[] =>
  us.starters
    .flatMap(({ role, player, lights }) =>
      lights
        .filter((light) => light.championId === championId && player !== null && !light.practice)
        .map(({ games, lastPlayed }) => ({ role, player: player!, games, lastPlayed })),
    )
    .toSorted((a, b) => (b.games ?? 0) - (a.games ?? 0))

export function holderCopy([main, ...others]: Holder[]): string {
  if (!main) return ''
  if (others.length === 0) {
    if (main.games === null || main.lastPlayed === null) return `On your list for ${main.player}.`
    // Without the year: a comfort pick is of the last 365 days, and each day is there once.
    return `Comfort pick of ${main.player}: ${plural(main.games, 'game')}, last ${dayOf(main.lastPlayed)}.`
  }
  const names = [main, ...others].map(
    ({ player, games }) => `${player} (${games === null ? 'your list' : plural(games, 'game')})`,
  )
  return `Comfort pick of ${list.format(names)}.`
}
