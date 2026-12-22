import type {
  Count,
  Objective,
  ObjectiveName,
  Pattern,
  Scout,
  TeamReport,
  Tendency,
} from '../../data/scout.ts'
import { rateOf, type Spread, type Stage } from '../../engine/scout.ts'
import { ROLES, type Role, type Starter, type Team } from '../../engine/types.ts'
import { date, number, percent, plural, ROLE_NAMES } from '../../ui/format.ts'
import { textOf, type Part, type TermId } from '../../ui/glossary.ts'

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

/** The same as a sentence about the team, to answer a question with it. */
export function answerCopy(team: string, tendency: Tendency, count: Count, nameOf: NameOf): string {
  const text = textOf(patternParts(tendency, nameOf))
  const often = `${percent(rateOf(count))} of the time.`
  switch (tendency.kind) {
    case 'first_pick':
    case 'last_pick':
      return `${team}'s ${lower(text)} ${often}`
    case 'ban_role':
      return `${team} spends ${lower(text)} ${often}`
    default:
      return `${team} ${lower(text)} ${often}`
  }
}

const lower = (text: string) => text[0]!.toLowerCase() + text.slice(1)

/** Why there is no strong tendency to answer with. Null when there is one. */
export function noTendencyCopy(team: TeamReport, { league, rule, patterns }: Scout) {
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
    ? [`of the ${number(total)} games where it was `, { term: 'available', text: 'available' }]
    : [`of ${plural(total, 'game')}`]
}

export const leagueCopy = (league: Count, unit = 'game') =>
  `League ${percent(rateOf(league))} of ${plural(league[1], unit)}`

/** Said in the line itself when both halves of the season were very different. */
export const changeCopy = (change: Tendency['change']) =>
  change === null ? null : change === 'up' ? 'More in the second half' : 'Less in the second half'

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
  return {
    title: `Comfort picks go from ${percent(rateOf(first.comfort))} in Game 1 to ${percent(rateOf(last.comfort))} from Game 3 on.`,
    detail: null,
  }
}

const pair = (count: Count) => `${number(count[0])} of ${number(count[1])}`

export const stageSampleCopy = (team: string, stages: Stage[]) => {
  const [first, , last] = stages as [Stage, Stage, Stage]
  return `${team}: ${pair(first.comfort)} picks in ${number(first.series)} series, then ${pair(last.comfort)} in ${number(last.series)}.`
}

export const stageLeagueParts = (first: Count, last: Count): Part[] => [
  { term: 'league', text: 'League' },
  `: ${percent(rateOf(first))} of ${number(first[1])} picks to ${percent(rateOf(last))} of ${number(last[1])}.`,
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
    detail: `The habits above belong to the team that played the ${league}. These are the players of 2027, each with their own last 365 days on any team.`,
  }
}

/** What each starter has to do with the 2026 team. */
export function starterCopy(
  { stays, games }: TeamReport['starters'][number],
  starter: Starter,
  total: number,
): string {
  if (starter.player === null) return 'Not confirmed yet'
  const share = games === total ? `all ${number(total)} games` : `${number(games)} of ${number(total)} games`
  if (stays) return `Stays, played ${share}`
  return games > 0 ? `Played ${share}, not the last one` : 'New to the team'
}

/** A strong habit if there is one. Otherwise it says so, with the same calm. */
export function objectivesCopy(team: TeamReport, countOf: (objective: Objective) => Count) {
  const habit = team.tendencies.find(
    ({ kind, strength }) => kind === 'objective' && strength === 'strong',
  )
  const objective = team.objectives.find((one) => one.objective === habit?.subject)
  if (!objective) return `No first objective is a clear habit of ${team.name}.`
  const name = OBJECTIVES[objective.objective]
  return `${team.name} takes the first ${name} ${percent(rateOf(countOf(objective)))} of the time.`
}

export const minuteCopy = ({ averageMinute, leagueAverageMinute }: Objective) =>
  averageMinute === null
    ? 'Too few times for an average minute.'
    : `When they do, at minute ${averageMinute} on average${leagueAverageMinute === null ? '' : ` (league ${leagueAverageMinute})`}.`

export interface Holder {
  role: Role
  player: string
  games: number
  lastPlayed: string
}

/** Who of our starters is comfortable on a champion, the one with more games first. */
export const holdersOf = (championId: string, us: Team): Holder[] =>
  us.starters
    .flatMap(({ role, player, lights }) =>
      lights
        .filter((light) => light.championId === championId && player !== null)
        .map(({ games, lastPlayed }) => ({ role, player: player!, games, lastPlayed })),
    )
    .toSorted((a, b) => b.games - a.games)

export function holderCopy([main, ...others]: Holder[]): string {
  if (!main) return ''
  if (others.length === 0) {
    return `A comfort pick of ${main.player}: ${plural(main.games, 'game')}, last on ${date(main.lastPlayed)}.`
  }
  const names = [main, ...others].map(({ player, games }) => `${player} (${plural(games, 'game')})`)
  return `A comfort pick of ${list.format(names)}.`
}
