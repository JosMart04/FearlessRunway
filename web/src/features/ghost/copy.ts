import type { Ghost, Hits } from '../../data/ghost.ts'
import type { Candidate, GhostRole } from '../../engine/ghost.ts'
import { recordOf } from '../../engine/runway.ts'
import type { Role, Starter } from '../../engine/types.ts'
import { date, number, percent, plural, ROLE_NAMES } from '../../ui/format.ts'

const list = new Intl.ListFormat('en-US')
const either = new Intl.ListFormat('en-US', { type: 'disjunction' })

/** The simplest way to say a rate: "2 of 5" for 40%. */
export function outOf(rate: number): string {
  const [best] = [2, 3, 4, 5]
    .map((of) => ({ of, times: Math.round(rate * of) }))
    .toSorted((a, b) => Math.abs(rate - a.times / a.of) - Math.abs(rate - b.times / b.of) || a.of - b.of)
  return `${best!.times} of ${best!.of}`
}

const pair = ({ hits, picks }: Hits) => `${number(hits)} of ${number(picks)} picks`

/** How often the list was right, always with its sample and with what luck would give. */
export function measuredCopy({ measured }: Ghost): { main: string; detail: string } | null {
  if (!measured) return null
  const { five, opening, season, chance } = measured
  return {
    main: `The real pick was in a list like this about ${outOf(five.hits / five.picks)} times.`,
    detail: `${pair(five)}, ${season} (${five.low} to ${five.high}%). In the first split alone, ${percent(opening.hits / opening.picks)} of ${number(opening.picks)}. Five available champions at random: about ${Math.round(chance / 10)}%.`,
  }
}

/** Where the list comes from. It is about the league, whoever the opponent is. */
export const sourceCopy = ({ games }: Ghost, team: string) =>
  `To play against: what pros picked most in each role in the last ${number(games)} games of the data. Not the picks of ${team}: with the same draft, any team gets the same list.`

export const gamesCopy = ({ games, days: [first, last], leagues }: Ghost) =>
  `Those ${number(games)} games are of the ${list.format(leagues)}, ${date(first)} to ${date(last)}.`

export const rolesCopy = ({ roles }: Candidate) => either.format(roles.map(({ role }) => ROLE_NAMES[role]))

/** "22 of 200 mid picks (11%)". */
export const shareCopy = ({ role, picks, of }: GhostRole) =>
  `${number(picks)} of ${number(of)} ${role} picks (${percent(picks / of)})`

/** What the player of that role has on record with the champion. It has no part in the order. */
export function playerCopy(starter: Starter, championId: string, once: Ghost['once']): string {
  const { player, playerId, lights, removed = [] } = starter
  if (player === null) return 'Nobody confirmed in this spot'
  const light = lights.find((one) => one.championId === championId)
  if (light?.practice) return `${player}: to practice, on your list`
  if (light?.added) return `${player}: on your list, not a comfort pick in this data`
  const known = light ?? removed.find((one) => one.championId === championId)
  if (known?.games != null && known.lastPlayed !== null) {
    return `${player}: ${plural(known.games, 'game')} on it, last on ${date(known.lastPlayed)}${light ? '' : ', removed by you'}`
  }
  switch (recordOf(starter)) {
    case 'no-games':
      return `${player}: no games in this data`
    case 'new-role':
      return `${player}: no record in this role`
    case 'no-recent-games':
      return `${player}: no games in 365 days of this data`
  }
  if (playerId !== null && once[playerId]?.includes(championId)) {
    return `${player}: 1 game on it in 365 days of this data`
  }
  // Of somebody that the coach brought in, only the comfort picks are here.
  return starter.changed
    ? `${player}: fewer than 2 games on it in 365 days of this data`
    : `${player}: no games on it in 365 days of this data`
}

export const openCopy = (open: readonly Role[]) =>
  open.length === 5 ? 'every role' : list.format(open.map((role) => ROLE_NAMES[role]))

/** "Ryze for Saint", said after the rival has picked. */
export const drawnCopy = (team: string, champion: string, player: string | null, role: Role) =>
  `${team} picks ${champion} for ${player ?? ROLE_NAMES[role]}.`
