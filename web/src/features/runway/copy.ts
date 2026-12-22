import type { Chance } from '../../engine/curve.ts'
import type { Headline } from '../../engine/headline.ts'
import type { Level, RecordStatus, Runway } from '../../engine/runway.ts'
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
    detail: `${player} has ${plural(runway.options, 'comfort pick')} to choose from. ${chanceCopy(runway.options, chance(runway.options))}`,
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

/** Second line of a runway with lights: its sample and the league median, or the pick made. */
export function sampleCopy(runway: Runway, planner: Planner, championName: (id: string) => string) {
  const { starter, record, picked, options } = runway
  if (record === 'small-sample') return 'Not enough games'
  if (picked) return `picked ${championName(picked)} from ${options}`
  const median = planner.baselines[starter.role].medianLights
  return `${plural(starter.windowGames, 'game')}, median ${median}`
}
