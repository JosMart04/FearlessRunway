import { describe, expect, it } from 'vitest'
import { examplePlanner as planner } from '../../data/example.ts'
import { examplePlayers } from '../../data/example-players.ts'
import { playersById } from '../../data/players.ts'
import { firstPicks, picksOf, picksOfEachRole, winsCopy, wonCopy } from './player-picks.ts'

const byId = playersById(examplePlayers)
const [, summit] = planner.teams
const of = (role: string, starter = summit!.starters.find((one) => one.role === role)!) => picksOf(starter, byId, planner)

describe('the picks that a rival player uses most', () => {
  it('are five at most, the most played first, and out of all their games', () => {
    const { picks, games, role } = of('mid')!
    expect(role).toBe('mid')
    expect(picks.map(({ games: times }) => times)).toEqual([7, 6, 5, 4, 4])
    expect(picks[0]).toMatchObject({ championId: 'example-azir', wins: [4, 7] })
    expect(games).toBe(summit!.starters[2]!.windowGames)
  })

  it('go next to how often pros pick that champion in the same role', () => {
    const [azir] = of('mid')!.picks
    // Azir was picked 4 and 7 times as mid by both teams of the example.
    expect(azir!.league[0]).toBe(11)
    const total = planner.champions.reduce((sum, { picks }) => sum + (picks?.[2] ?? 0), 0)
    expect(azir!.league[1]).toBe(total)
  })

  it('keep the role they were played in when the player has a new one', () => {
    const { picks, role } = of('support')!
    expect(role).toBe('top')
    expect(picks[0]).toMatchObject({ championId: 'example-ornn', games: 7 })
    expect(picks[0]!.league[1]).toBe(planner.champions.reduce((sum, { picks: all }) => sum + (all?.[0] ?? 0), 0))
  })

  it('are nothing for a player without games in this data', () => {
    expect(picksOf(planner.teams[0]!.starters[0]!, byId, planner)).toBeNull()
  })
})

describe('champions with as many games and the same last day', () => {
  const id = (name: string) => planner.champions.find((one) => one.name === name)!.id
  const player = examplePlayers.players.find((one) => one.id === summit!.starters.find(({ role }) => role === 'mid')!.playerId)!
  const played = (name: string, games: number, lastPlayed: string) => ({ championId: id(name), games, wins: [1, games] as [number, number], lastPlayed, leagues: [0] })
  const tied = [played('Zeri', 3, '2029-12-01'), played('Ahri', 3, '2029-12-01'), played('Jinx', 3, '2029-12-01'), played('Azir', 3, '2029-12-02'), played('Orianna', 5, '2029-01-01')]
  const orderOf = (champions: typeof tied) =>
    picksOf({ playerId: player.id }, new Map([[player.id, { ...player, champions }]]), planner)!.all.map(({ championId }) => championId)

  it('go by name, whatever order they come in: each browser had its own', () => {
    const right = ['Orianna', 'Azir', 'Ahri', 'Jinx', 'Zeri'].map(id)
    const turned = tied.map((_, start) => [...tied.slice(start), ...tied.slice(0, start)])
    for (const all of [...turned, ...turned.map((one) => one.toReversed())]) expect(orderOf(all)).toEqual(right)
  })
})

describe('the first picks, for what goes to the meeting', () => {
  const cut = (pick: string) => {
    const { first, level } = firstPicks(of(pick)!.all)
    return [first.map(({ games }) => games), level.map(({ games }) => games)]
  }

  it('say who is level with the last one, and nobody else', () => {
    expect(cut('bot')).toEqual([[6, 5, 4], [4]])
    expect(cut('top')).toEqual([[6, 5, 4], [4]])
    expect(cut('mid')).toEqual([[7, 6, 5], []])
  })

  it('are all of them when there are three or fewer', () => {
    expect(cut('jungle')).toEqual([[3, 2, 2], []])
    expect(firstPicks([])).toEqual({ first: [], level: [] })
  })
})

it('wins say how many games have no valid result, so the two numbers can be read together', () => {
  expect(winsCopy([2, 2], 3)).toBe('won 2 of 2, 1 without a valid result')
  expect(winsCopy([1, 4], 6)).toBe('won 1 of 4, 2 without a valid result')
})

it('next to the games of the champion, wins say only what is not there yet', () => {
  expect(wonCopy([1, 6], 6)).toBe('Won 1.')
  expect(wonCopy([2, 2], 3)).toBe('Won 2, 1 without a valid result.')
  expect(wonCopy([0, 0], 2)).toBe('No valid results.')
  expect(wonCopy(undefined, 2)).toBe('')
})

it('the picks of the pros are said once only when they are the same in the five roles', () => {
  // The invented teams have other picks in each role.
  expect(picksOfEachRole(planner)).toBeNull()
  const same = planner.champions.map((one) => ({ ...one, picks: [3, 3, 3, 3, 3] }))
  expect(picksOfEachRole({ champions: same })).toBe(3 * same.length)
  expect(picksOf(summit!.starters[2]!, byId, { champions: same })!.picks[0]!.league[1]).toBe(3 * same.length)
})

it('wins are a count with its sample, and nothing else', () => {
  expect(winsCopy([1, 6], 6)).toBe('won 1 of 6')
  expect(winsCopy([0, 0], 2)).toBe('no valid results')
  expect(winsCopy(undefined, 2)).toBe('')
})
