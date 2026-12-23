/** What Look ahead may say, with recent games and after a long time without them. */
import { describe, expect, it } from 'vitest'
import { examplePlanner, idOf } from '../../data/example.ts'
import type { Planner } from '../../data/planner.ts'
import { lookAhead, referenceOf } from '../../engine/lookahead.ts'
import { runway } from '../../engine/runway.ts'
import { createSeries } from '../../engine/series.ts'
import { methodCopy } from '../../ui/coverage.ts'
import { chanceNote, errorCopy, gamesAheadCopy, goneCopy, goneText, orderCopy, pickedCopy, poolCopy, spendingCopy } from './look-ahead-copy.ts'

const at = (age: number | null): Planner => ({ ...examplePlanner, lookAhead: { ...examplePlanner.lookAhead!, age } })
const [old, fresh] = [at(103), at(12)]
const mid = examplePlanner.teams[0]!.starters[2]!
const nameOf = (id: string) => examplePlanner.champions.find((one) => one.id === id)!.name
const ahead = (planner: Planner) => {
  const series = createSeries()
  return lookAhead(referenceOf(planner), series, series.games.map((_, game) => runway(series, game, 'us', mid)))
}
const everything = (planner: Planner) =>
  [
    methodCopy(planner),
    errorCopy(planner),
    gamesAheadCopy(ahead(planner)),
    poolCopy(planner, mid),
    ...orderCopy(planner, mid, nameOf).flatMap(({ title, text }) => [title, text]),
    ...mid.lights.flatMap(({ championId }) => spendingCopy(planner, championId, mid, 5).map(({ text }) => text)),
  ].join(' ')

describe('after a long time without games', () => {
  it('is a subtraction with its measured error, and never a habit', () => {
    expect(gamesAheadCopy(ahead(old))).toBe(
      'Look ahead: about 5 comfort picks in Game 2, 4 in Game 3, 3 in Game 4, and 2 in Game 5.',
    )
    expect(methodCopy(old)).toBe(
      'Last game used: Dec 11, 2029, 103 days before Jan 20, 2030. After more than 30 days without games, Look ahead only takes one comfort pick away for each game without a plan.',
    )
    expect(errorCopy(old)).toBe(
      'Tested on 48 series of the Example League 2029 with 100 days without games: off by 0.8 comfort picks on average. Counting champion by champion, by 0.9.',
    )
    expect(everything(old)).not.toMatch(/usually/i)
  })

  it('says of a champion only what was picked, next to the pool of its player', () => {
    expect(orderCopy(old, mid, nameOf)).toEqual([])
    expect(goneCopy(old, idOf('Orianna'), 5)).toBeNull()
    expect(spendingCopy(old, idOf('Orianna'), mid, 5).map(({ text }) => text)).toEqual([
      'Picked in 26 of the 71 games where it was still open (37%), in the last 100 pro games, Aug 2, 2029 to Dec 11, 2029.',
      expect.stringMatching(/^The pool of Ternby: \d+%, \d+ of \d+\.$/),
      'In the test with 100 days without games, this count did not tell which champion goes first.',
    ])
  })
})

describe('with recent games', () => {
  it('counts champion by champion, and says from which game each one is usually gone', () => {
    expect(gamesAheadCopy(ahead(fresh))).toMatch(/^Look ahead: usually 5 comfort picks in Game 2, /)
    expect(methodCopy(fresh)).toMatch(/12 days before Jan 20, 2030\. With 30 days or less, Look ahead counts how often pros spent each champion in the last 100 games\.$/)
    expect(errorCopy(fresh)).toBe(
      'Tested on 48 series of the Example League 2029 with 30 days without games: off by 0.7 comfort picks on average.',
    )
    expect(goneCopy(fresh, idOf('Orianna'), 5)).toBe('Usually gone by Game 3, whoever picks it.')
    expect(goneText(null, 5)).toBe('Usually still there in Game 5.')
    expect(goneText(null, 3)).toBe('Usually still there in Game 3.')
    const [first, last] = orderCopy(fresh, mid, nameOf)
    expect(first!.title).toBe('Usually gone earlier')
    expect(last!.title).toBe('Usually still there later')
    expect(spendingCopy(fresh, idOf('Orianna'), mid, 5)[0]).toEqual({
      text: 'Usually gone by Game 3, whoever picks it.',
      isMain: true,
    })
  })

  it('is that until 30 days, and from 31 on it is not', () => {
    expect(referenceOf(at(30))).not.toBeNull()
    expect(referenceOf(at(31))).toBeNull()
    expect(referenceOf(at(null))).toBeNull()
    expect(everything(at(31))).not.toMatch(/usually/i)
  })
})

it('never compares with the average of every champion, nor promises anything', () => {
  for (const planner of [old, fresh]) {
    const [picks, open] = planner.lookAhead!.everybody
    expect(everything(planner)).not.toContain(`${picks.toLocaleString('en-US')} of`)
    expect(everything(planner)).not.toContain(open.toLocaleString('en-US'))
    expect(everything(planner)).not.toMatch(/\bwin|should|recommend|never goes up/i)
  }
})

it('says nothing in a replay, where none of this was known', () => {
  const day: Planner = { ...examplePlanner, lookAhead: undefined }
  expect(pickedCopy(day, idOf('Orianna'))).toBeNull()
  expect(methodCopy(day)).toBeNull()
  expect(spendingCopy(day, idOf('Orianna'), mid, 5)).toEqual([])
})

it('a light says its chance in words', () => {
  expect(chanceNote(0.62, 2)).toBe('still open about 62% of the time by Game 3')
})
