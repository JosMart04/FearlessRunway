/** What the night before may say: also its misses, and never that one series proves anything. */
import { describe, expect, it } from 'vitest'
import { examplePlanner, idOf } from '../../data/example.ts'
import { exampleReplays } from '../../data/example-replay.ts'
import type { Replay } from '../../data/replay.ts'
import { nightOf, type NightPlayer } from '../../engine/night.ts'
import { orderCopy, spendingCopy } from '../runway/look-ahead-copy.ts'
import { plannerOf, plannerOfNight } from './copy.ts'
import { duringCopy, endCopy, eveCopy, missesCopy, notPlayedCopy, offCopy } from './night-copy.ts'

const [final] = exampleReplays.series as [Replay, Replay]
const players = nightOf(final)
const measured = examplePlanner.lookAhead!.measured
/** As if the rule had said some numbers over what was left, the same for everybody. */
const saying = (offs: number[]): NightPlayer[] =>
  players.map((player) => ({
    ...player,
    ahead: player.ahead.map((one, game) => one && { ...one, left: (player.left[game] ?? 0) + (offs[game] ?? 0) }),
  }))

it('before the series it says until which day it knows', () => {
  const { title, detail } = eveCopy(final, players, 4)
  expect(title).toMatch(/^The night before: \d+ of 66 comfort picks usually left by Game 5\.$/)
  expect(detail).toBe(
    'By the 100 pro games until Sep 14, 2029, and nothing later. Press Play to see what really happened.',
  )
  expect(eveCopy(final, players, 0).title).toBe('The night before: 66 comfort picks to start with.')
})

it('during the series it puts what was said next to what was left', () => {
  expect(duringCopy(saying([0, 1, 0, 0]), 1)).toEqual({
    title: expect.stringMatching(/^Before Game 2 the rule said (\d+) comfort picks left\. There were \d+\.$/),
    detail: 'Off by 1.0 for each player on average. Bans of the game are not counted here.',
  })
  expect(duringCopy(players, 0).title).toBe('Game 1 spends the first ones.')
})

describe('at the end', () => {
  it('goes next to the test, and one series proves nothing, good or bad', () => {
    for (const offs of [[0, 0, 0, 0], [0, 3, 3, 3]]) {
      const { title, detail } = endCopy(final, saying(offs), measured)
      expect(title).toBe(`In this series the rule was off by ${offs[1]}.0 comfort picks on average.`)
      expect(detail).toBe('In the test, by 0.6 over 48 series of the Example League 2029. One series proves nothing.')
    }
    expect(endCopy(final, players, null).detail).toBe('One series proves nothing.')
  })

  it('counts the misses and names the largest ones', () => {
    expect(missesCopy(final, saying([0, 0, 0, 0]))).toBe(
      'Of 30 numbers, 30 were exact, 0 were off by one and 0 by more.',
    )
    const one = saying([0, 0, 1, 0]).map((player, index) =>
      index === 2 ? { ...player, ahead: player.ahead.map((ahead, game) => (ahead && game === 3 ? { ...ahead, left: player.left[3]! + 4 } : ahead)) } : player,
    )
    expect(missesCopy(final, one)).toBe(
      'Of 30 numbers, 19 were exact, 10 were off by one and 1 by more. The largest, by 4: Mid Ternby in Game 4, 5 said and 1 left.',
    )
    // Three at most by their names, and never as if there were no more.
    expect(missesCopy(final, saying([0, 2, 0, 0]))).toMatch(/The largest, by 2: (?:[^;]+; ){3}and 7 more\.$/)
  })

  it('says a difference in words, and which games nobody played', () => {
    expect([0, -1, 2].map(offCopy)).toEqual(['exact', '1 more', '2 fewer'])
    expect(notPlayedCopy(final)).toBe('1 game of the format was not played, so there is nothing to compare there.')
    expect(notPlayedCopy({ ...final, games: [...final.games, final.games[0]!] })).toBe('')
  })
})

describe('the planner of that night', () => {
  const night = plannerOfNight(examplePlanner, final)

  it('has the counts of that night, and neither the curve nor the medians of the day', () => {
    expect(night.lookAhead!.days[1]).toBe('2029-09-14')
    expect(night.lookAhead!.age).toBe(1)
    expect(night.curve).toEqual([])
    expect(Object.values(night.baselines).every(({ medianLights }) => medianLights === null)).toBe(true)
    // Not the ones of today, and nothing where that night did not know a champion.
    expect(night.champions.find(({ id }) => id === idOf('Orianna'))!.spent).toEqual([30, 70])
    expect(night.champions.find(({ id }) => id === idOf('Camille'))!.spent).toBeUndefined()
  })

  it('may say "usually gone", because its data was one day old', () => {
    const mid = final.teams[0].starters[2]!
    expect(spendingCopy(night, idOf('Orianna'), mid, 5)[0]!.text).toBe('Usually gone by Game 3, whoever picks it.')
    expect(orderCopy(night, mid, (id) => id)).toHaveLength(2)
  })

  it('leaves the ordinary replay without any of it', () => {
    expect(plannerOf(examplePlanner, final).lookAhead).toBeUndefined()
  })
})
