import type { Chance } from '../../engine/curve.ts'
import type { Action, Cost, Pain } from '../../engine/decision.ts'
import type { Headline } from '../../engine/headline.ts'
import type { Level, LightState, RecordStatus, Runway } from '../../engine/runway.ts'
import type { Refusal } from '../../engine/series.ts'
import type { Lineups, Role, Side, Starter } from '../../engine/types.ts'
import type { Planner } from '../../data/planner.ts'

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
    return `${name} was played in Game ${pickedBefore + 1}, so this pick no longer holds. ${plural(left, 'comfort pick')} left to replace it.`
  }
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
): string {
  const played = games === null ? 'not a comfort pick' : plural(games, 'game')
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
export function costCopy(action: Action, costs: Cost[], game: number, last: number, name: string) {
  if (action.kind === 'ban') {
    return costs.length > 0
      ? `Banning ${name} turns off a light in Game ${game + 1} only.`
      : `Banning ${name} turns off no lights in Game ${game + 1}.`
  }
  const role = ROLE_NAMES[action.role!]
  if (game === last) return `Game ${game + 1} is the last one: playing ${name} costs nothing later.`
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

/** One line per runway that loses or gains options. */
export function costLines(costs: Cost[]): CostLine[] {
  const lanes = new Map<string, Cost[]>()
  for (const cost of costs) {
    const key = `${cost.side}-${cost.role}`
    lanes.set(key, [...(lanes.get(key) ?? []), cost])
  }
  return [...lanes].map(([key, lane]) => {
    const { side, role, player, from, to, game } = lane[0]!
    const turn = lane.find(
      (cost) =>
        cost.level !== cost.levelBefore && (cost.level === 'low' || cost.level === 'critical'),
    )
    return {
      key,
      side,
      runway: `${ROLE_NAMES[role]} ${player ?? ''}`,
      change: `${from} to ${to} from Game ${game + 1}`,
      alert: turn
        ? {
            level: turn.level as 'low' | 'critical',
            text: `${LEVEL_NAMES[turn.level]} in Game ${turn.game + 1}`,
          }
        : null,
    }
  })
}

/** Who loses more if a contested champion disappears, in points of the runway curve. */
export function painCopy({ total, hurtsMore }: Pain, lineups: Lineups): string {
  if (hurtsMore === null) return 'Not enough games to say which team loses more without it.'
  const points = (side: Side) => Math.round((total[side] ?? 0) * 100)
  if (hurtsMore === 'even') {
    return `Losing it costs both teams the same: ${plural(points('us'), 'point')} of comfort chance.`
  }
  const other = hurtsMore === 'us' ? 'them' : 'us'
  return `Losing it costs ${lineups[hurtsMore].name} more: ${plural(points(hurtsMore), 'point')} of comfort chance, against ${points(other)} for ${lineups[other].name}.`
}
