import type { Chance } from '../../engine/curve.ts'
import type { Action, Cost, Pain } from '../../engine/decision.ts'
import type { Headline } from '../../engine/headline.ts'
import {
  recordOf,
  type Level,
  type LightState,
  type RecordStatus,
  type Runway,
} from '../../engine/runway.ts'
import type { Refusal } from '../../engine/series.ts'
import {
  SIDES,
  type ActionKind,
  type Lineups,
  type Role,
  type Side,
  type Starter,
} from '../../engine/types.ts'
import type { Planner } from '../../data/planner.ts'
import type { ExampleState } from './plan.ts'

export const ROLE_NAMES: Record<Role, string> = {
  top: 'Top',
  jungle: 'Jungle',
  mid: 'Mid',
  bot: 'Bot',
  support: 'Support',
}

export const LEVEL_NAMES: Record<Level, string | null> = {
  clear: null,
  low: 'Low',
  critical: 'Critical',
  unknown: null,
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

const list = new Intl.ListFormat('en-US')

/** Why a runway has no lights, or not enough of them to judge. Null when it can be judged. */
export function recordNote(record: RecordStatus, starter: Starter): string | null {
  const { player, recordedGames, recordedRole, role, windowGames } = starter
  switch (record) {
    case 'known':
      return null
    case 'open-spot':
      return `No ${ROLE_NAMES[role]} starter confirmed. This runway starts empty.`
    case 'no-games':
      return `No pro games on record for ${player}. This runway starts empty.`
    case 'new-role': {
      // The usual role, not "all": the role of a single game is inferred and can be wrong.
      const elsewhere = recordedRole ? `, usual role ${recordedRole}` : ''
      return `${plural(recordedGames, 'pro game')} on record${elsewhere}. This runway starts empty because the role is new.`
    }
    case 'no-recent-games':
      return `No pro games in the last 365 days for ${player}. This runway starts empty.`
    case 'small-sample':
      return `Not enough games: ${number(windowGames)} in the last 365 days.`
  }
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

/** Nobody has the champion as a comfort pick, or nobody that the record can speak for. */
export function nobodyCopy(lineups: Lineups): string {
  const unknown = SIDES.flatMap((side) => lineups[side].starters)
    .filter((starter) => recordOf(starter) !== 'known')
    .map(({ player, role }) => player ?? `the open ${ROLE_NAMES[role]} spot`)
  return unknown.length === 0
    ? 'Not a comfort pick for anyone in this matchup.'
    : `Not a comfort pick for any player with enough games on record. Unknown for ${list.format(unknown)}.`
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

/** Said when a change throws picks or bans away. Null when there was nothing to lose. */
export function removedCopy(what: string, { pick, ban }: Record<ActionKind, number>) {
  if (pick + ban === 0) return null
  const parts = [pick > 0 && plural(pick, 'pick'), ban > 0 && plural(ban, 'ban')]
  const removed = list.format(parts.filter((part) => part !== false))
  return `${what}: ${removed} removed. Undo brings ${pick + ban === 1 ? 'it' : 'them'} back.`
}

export interface HeadlineCopy {
  title: string
  detail: string
}

const nameOf = (side: Side, role: Role, lineups: Lineups) =>
  side === 'us' ? ROLE_NAMES[role] : `${lineups.them.name}'s ${ROLE_NAMES[role]}`

export function headlineCopy(
  result: Headline,
  lineups: Lineups,
  planner: Planner,
  chance: (options: number) => Chance | null,
): HeadlineCopy {
  if (result.kind === 'no-data') {
    return {
      title: `Not enough games to compare ${lineups.us.name}'s runways.`,
      detail: `It takes ${planner.minimumGames} games in the last ${planner.windowDays} days to judge one.`,
    }
  }
  const { runway } = result
  const { role, player } = runway.starter
  if (result.kind === 'shortest') {
    return {
      title: `${ROLE_NAMES[role]} is ${lineups.us.name}'s shortest runway.`,
      detail: `${player} starts with ${plural(runway.options, 'comfort pick')} from ${plural(runway.starter.windowGames, 'game')}. ${baselineCopy(role, planner)}`,
    }
  }
  const name = nameOf(runway.side, role, lineups)
  const verb =
    result.kind === 'low'
      ? 'is running short'
      : runway.options === 0
        ? 'runs out of runway'
        : 'is almost out of runway'
  return {
    title: `${name} ${verb} in Game ${result.game + 1}.`,
    detail: `${player} ${runway.picked ? 'had' : 'has'} ${plural(runway.options, 'comfort pick')} to choose from. ${chanceCopy(runway.options, chance(runway.options))}`,
  }
}

export function chanceCopy(options: number, chance: Chance | null): string {
  if (!chance) return ''
  const situation = options === 0 ? 'none left' : `${number(options)} left`
  return `With ${situation}, pros picked a comfort champion ${percent(chance.rate)} of the time (${number(chance.picks)} picks).`
}

export function baselineCopy(role: Role, { baselines, leagues }: Planner): string {
  const { players, medianLights } = baselines[role]
  if (medianLights === null) return ''
  return `League median for ${ROLE_NAMES[role]}: ${medianLights} (${plural(players, 'player')}, ${list.format(leagues)}).`
}

/** The two lines next to the big number: what it counts, then its sample and league median. */
export function laneCopy(
  runway: Runway,
  { baselines }: Planner,
  championName: (id: string) => string,
): [string | null, string | null] {
  const { starter, record, picked, pickedBefore, options, left, lights } = runway
  if (picked && pickedBefore !== null) {
    return [`${championName(picked)} is gone:`, `played in Game ${pickedBefore + 1}`]
  }
  if (lights.length === 0) return [null, null]
  if (record === 'small-sample') {
    return [
      'Not enough games',
      picked ? `at pick, ${left} left now` : `from ${plural(starter.windowGames, 'game')}`,
    ]
  }
  if (picked) return [options === 1 ? 'option at pick' : 'options at pick', `${left} left now`]
  return [
    `from ${plural(starter.windowGames, 'game')}`,
    `league median ${baselines[starter.role].medianLights}`,
  ]
}

/** The same in full: the number at the pick, what the pick spent and what went out later. */
export function optionsCopy(runway: Runway, game: number, championName: (id: string) => string) {
  const { starter, picked, pickedBefore, options, left, lights } = runway
  const player = starter.player ?? ROLE_NAMES[starter.role]
  if (!picked) {
    return `${player} has ${plural(options, 'comfort pick')} to choose from in Game ${game + 1}.`
  }
  const name = championName(picked)
  if (pickedBefore !== null) {
    const broken = `${name} was played in Game ${pickedBefore + 1}, so this pick no longer holds.`
    return lights.length === 0 ? broken : `${broken} ${plural(left, 'comfort pick')} left to replace it.`
  }
  // Without a single light there is nothing to compare the pick with.
  if (lights.length === 0) return `${player} picked ${name}.`
  const comfort = lights.some((light) => light.championId === picked)
  const had = `${player} had ${plural(options, 'comfort pick')} to choose from when picking ${name}`
  const later = options - left - (comfort ? 1 : 0)
  const rest = `${left === 0 ? 'none' : number(left)} ${left === 1 ? 'is' : 'are'} left now`
  const outside = comfort ? '' : ', which is not one of them'
  return later > 0
    ? `${had}${outside}. Later turns took ${number(later)} more: ${rest}.`
    : `${had}${outside}. ${rest[0]!.toUpperCase()}${rest.slice(1)}.`
}

/** A light for screen readers. */
export function lightCopy(
  name: string,
  state: LightState,
  contested: boolean,
  games: number | null,
  record: RecordStatus,
): string {
  const played = games === null ? outsideCopy(record) : plural(games, 'game')
  switch (state.kind) {
    case 'available':
      return `${name}, available, ${played}${contested ? ', contested' : ''}`
    case 'picked':
      return `${name}, picked in this game, ${played}`
    case 'used':
      return `${name}, played in Game ${state.game + 1}`
    case 'banned':
      return `${name}, banned in this game`
  }
}

export function refusalCopy(reason: Refusal, player: string): string {
  switch (reason) {
    case 'played-earlier':
      return 'Already played in an earlier game.'
    case 'already-in-draft':
      return 'Already in the draft of this game.'
    case 'role-taken':
      return `${player} has already picked in another turn of this game.`
    case 'draft-full':
      return 'No turns left for that team in this game.'
  }
}

/** What an action costs the runway that makes it, said before deciding. */
export function costCopy(
  action: Action,
  costs: Cost[],
  game: number,
  last: number,
  name: string,
  picker: Runway,
) {
  if (action.kind === 'ban') {
    return costs.length > 0
      ? `Banning ${name} turns off a light in Game ${game + 1} only.`
      : `Banning ${name} turns off no lights in Game ${game + 1}.`
  }
  const role = ROLE_NAMES[action.role!]
  if (game === last) return `Game ${game + 1} is the last one: playing ${name} costs nothing later.`
  if (picker.lights.length === 0) {
    return `What playing ${name} costs ${role} later is unknown: its runway has no games to count.`
  }
  const next = costs.find(
    (cost) => cost.side === action.side && cost.role === action.role && cost.game === game + 1,
  )
  return next
    ? `Playing ${name} now leaves ${role} with ${plural(next.to, 'comfort pick')} for Game ${game + 2}.`
    : `Playing ${name} now does not change ${role}'s comfort picks for Game ${game + 2}.`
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
    losses[side].map(({ runway, now, without, drop }) => {
      const { role, player } = runway.starter
      const { left } = runway
      return {
        key: `${side}-${role}`,
        side,
        runway: `${ROLE_NAMES[role]} ${player ?? ''}`,
        change:
          drop === null || !now || !without
            ? 'not enough games to give a chance'
            : drop === 0
              ? `stays at ${percent(now.rate)} with ${left} or ${left - 1} left (${number(now.picks)} picks)`
              : `${percent(now.rate)} with ${left} left (${number(now.picks)} picks), ${percent(without.rate)} with ${left - 1} (${number(without.picks)} picks)`,
      }
    }),
  )
  if (lines.length === 0) return null
  const summary =
    hurtsMore === null
      ? 'Not enough games to compare both teams.'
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
