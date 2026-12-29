import type { Coverage } from '../../data/planner.ts'
import type { Duo, Players } from '../../data/players.ts'
import { hasList, MINIMUM_GAMES, recordOf } from '../../engine/runway.ts'
import type { Starter } from '../../engine/types.ts'
import { isOld, notCoveredCopy } from '../../ui/coverage.ts'
import { date, number, plural, ROLE_NAMES } from '../../ui/format.ts'

const list = new Intl.ListFormat('en-US')

/**
 * How many of the ten the record can speak for in the role they will play, and why not the others.
 * A player with many games in another role is not a player without games.
 */
export function crewCopy(starters: Starter[], coverage: Coverage): { title: string; detail: string } {
  const known = starters.filter((starter) => recordOf(starter) === 'known').length
  const others = starters.filter((starter) => recordOf(starter) !== 'known')
  const count = known === starters.length ? 'All' : number(known)
  const missing = others.some((starter) => recordOf(starter) === 'no-games') ? ` ${notCoveredCopy(coverage)}` : ''
  return {
    title: `${count} of ${starters.length} players have enough pro games in their role.`.replace(
      /^All of (\d+)/,
      'All $1',
    ),
    detail:
      others.length === 0
        ? `Enough is ${MINIMUM_GAMES} games in the last 365 days.`
        : `${others.map(whyNot).join(' ')}${missing}${others.every(hasList) ? '' : ' Add the champions you know they play.'}`,
  }
}

function whyNot(starter: Starter): string {
  const { player, role, recordedGames, recordedRole, windowGames } = starter
  const practice = starter.lights.filter((light) => light.practice).length
  const added = starter.lights.filter((light) => light.added).length - practice
  const wrote = `${added > 0 ? ` You added ${added}.` : ''}${practice > 0 ? ` ${practice} to practice.` : ''}`
  switch (recordOf(starter)) {
    case 'open-spot':
      return `The ${ROLE_NAMES[role]} spot is open.${wrote}`
    case 'no-games':
      return `${player} has no games in this data.${wrote}`
    case 'new-role':
      return `${player} has ${number(recordedGames)} in this data, usually as ${recordedRole}: none in this role.${wrote}`
    case 'no-recent-games':
      return `${player} has none in this data in the last 365 days.${wrote}`
    default:
      return `${player} has only ${number(windowGames)} in this data in the last 365 days.${wrote}`
  }
}

/** Everything on record about a player, before any champion. */
export function recordCopy(starter: Starter, coverage: Coverage): string {
  const { player, recordedGames, recordedRole, windowGames, lastPlayed } = starter
  if (player === null) return 'Nobody is confirmed for this spot.'
  if (recordedGames === 0) return `No games in this data. ${notCoveredCopy(coverage)}`
  const role = recordedRole ? `, usual role ${recordedRole}` : ''
  return `${plural(recordedGames, 'pro game')} in this data since 2025${role}. ${number(windowGames)} in the last 365 days.${isOld(lastPlayed, coverage) ? ` The last one is from ${date(lastPlayed!)}: the data goes on until ${date(coverage.days[1])}.` : ''}`
}

export interface History {
  key: string
  who: string
  detail: string
}

/**
 * Players of one lineup who already have games together. Three or more with the same games are said
 * once: they were one team, not three duos.
 */
export function historyOf(starters: Starter[], { players, duos, teams }: Players): History[] {
  const nameOf = new Map(starters.flatMap(({ playerId, player }) => (playerId ? [[playerId, player!]] : [])))
  const inLineup = duos.filter((duo) => duo.players.every((index) => nameOf.has(players[index]!.id)))
  const groups = new Map<string, Duo[]>()
  for (const duo of inLineup) {
    const same = [duo.games, duo.wins.join(), duo.teams.join(), duo.lastPlayed].join('|')
    groups.set(same, [...(groups.get(same) ?? []), duo])
  }
  const order = starters.map(({ playerId }) => playerId)
  return [...groups.values()].flatMap((group) => {
    const people = [...new Set(group.flatMap((duo) => duo.players))]
    const everyPair = group.length === (people.length * (people.length - 1)) / 2
    return (everyPair ? [people] : group.map((duo) => duo.players)).map((indexes) => {
      const { games, wins, teams: where, lastPlayed } = group[0]!
      const ids = indexes
        .map((index) => players[index]!.id)
        .toSorted((a, b) => order.indexOf(a) - order.indexOf(b))
      return {
        key: ids.join(),
        who: list.format(ids.map((id) => nameOf.get(id)!)),
        detail: `${plural(games, 'game')} together with ${list.format(where.map((team) => teams[team]!))}, ${number(wins[0])} of ${number(wins[1])} won, last on ${date(lastPlayed)}`,
      }
    })
  })
}
