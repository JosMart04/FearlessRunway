import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Coverage } from '../data/planner.ts'
import { coverageLine, isOld, missingCopy, notCoveredCopy } from './coverage.ts'

const league = (name: string, season: number, first: string, last: string) => ({
  league: name,
  season,
  series: 10,
  games: 25,
  first,
  last,
})
const coverage: Coverage = {
  days: ['2029-01-15', '2030-10-12'],
  leagues: [
    league('North', 2029, '2029-01-15', '2029-09-28'),
    league('South', 2030, '2030-01-17', '2030-06-07'),
    league('East', 2030, '2030-01-24', '2030-10-12'),
  ],
  missing: ['the North 2030', 'the West', 'international events'],
}

describe('what the data does not have', () => {
  it('names what is not there, and the league of the last season that stops long before the others', () => {
    expect(missingCopy(coverage)).toBe(
      'Not in this data: the North 2030, the West, international events, and the South after Jun 7, 2030.',
    )
  })

  it('is said of a player without naming the league they played in', () => {
    expect(notCoveredCopy(coverage)).toBe('It does not cover the North 2030, the West, or international events.')
    expect(notCoveredCopy({ ...coverage, missing: [] })).toBe('')
  })
})

it('a last game is old when it is sixty days or more before the end of the data', () => {
  expect(isOld('2030-05-31', coverage)).toBe(true)
  expect(isOld('2030-08-13', coverage)).toBe(true)
  expect(isOld('2030-08-14', coverage)).toBe(false)
  expect(isOld('2030-10-12', coverage)).toBe(false)
  expect(isOld(null, coverage)).toBe(false)
})

it('the line of every screen has the last day', () => {
  expect(coverageLine(coverage)).toBe('Data to Oct 12, 2030:')
})

/** Local only: the file of the real export, which git ignores. */
const FILE = new URL('../../../derived/web/planner.json', import.meta.url)

it.skipIf(!existsSync(FILE))('with the real data, says exactly what is missing and who is old', () => {
  const planner = JSON.parse(readFileSync(FILE, 'utf-8')) as {
    coverage: Coverage
    teams: { starters: { player: string | null; lastPlayed: string | null }[] }[]
  }
  expect(missingCopy(planner.coverage)).toBe(
    'Not in this data: the LCK 2026, the LPL, international events, and the LEC after Jun 7, 2026.',
  )
  const old = planner.teams.flatMap(({ starters }) =>
    starters.filter(({ lastPlayed }) => isOld(lastPlayed, planner.coverage)).map(({ player }) => player),
  )
  expect(old.toSorted()).toEqual(['Ackerman', 'Clear', 'FBI', 'Naak Nako', 'Yukino', 'Zamudo', 'Zven'])
})
