import { describe, expect, it } from 'vitest'
import { exampleGhost } from '../../data/example-ghost.ts'
import { starter } from '../../engine/fixtures.ts'
import { gamesCopy, measuredCopy, openCopy, outOf, playerCopy, sourceCopy } from './copy.ts'

describe('what the list is worth', () => {
  it('goes with its sample, its interval, the first split and what luck would give', () => {
    const real = structuredClone(exampleGhost)
    real.measured = {
      season: 'LCS 2026',
      series: 75,
      five: { hits: 852, picks: 2120, low: 38, high: 43 },
      three: { hits: 556, picks: 2120, low: 24, high: 28 },
      role: 835,
      opening: { hits: 263, picks: 590, low: 40, high: 49 },
      chance: 33,
    }
    expect(measuredCopy(real)).toEqual({
      main: 'The real pick was in a list like this about 2 of 5 times.',
      detail:
        '852 of 2,120 picks, LCS 2026 (38 to 43%). In the first split alone, 45% of 590. Five available champions at random: about 3%.',
    })
    expect(measuredCopy({ ...exampleGhost, measured: null })).toBeNull()
  })

  it('is said with the simplest fraction', () => {
    expect([0.402, 0.5, 0.67, 0.26, 0.41].map(outOf)).toEqual(['2 of 5', '1 of 2', '2 of 3', '1 of 4', '2 of 5'])
  })
})

it('says that it comes from the league, and never calls it a prediction of the rival', () => {
  const text = `${sourceCopy(exampleGhost, 'Summit')} ${gamesCopy(exampleGhost)}`
  expect(text).toBe(
    'To play against: what pros picked most in each role in the last 20 games of the data. Not the picks of Summit: with the same draft, any team gets the same list. Those 20 games are of the Example League 2029, Oct 1, 2029 to Dec 10, 2029.',
  )
  expect(text).not.toMatch(/predict|will pick|likely/i)
})

describe('the record of the player, next to a champion', () => {
  const once = { mid: ['C'] }
  const mid = starter('mid', 'AB')
  const copy = (championId: string, who = mid) => playerCopy(who, championId, once)

  it('has the games there are, one or none', () => {
    expect(copy('A')).toBe('mid player: 2 games on it, last on Jan 1, 2030')
    expect(copy('C')).toBe('mid player: 1 game on it in 365 days of this data')
    expect(copy('D')).toBe('mid player: no games on it in 365 days of this data')
  })

  it('says what is not in this data, and why', () => {
    expect(copy('A', starter('mid', '', { recordedGames: 0, windowGames: 0 }))).toBe('mid player: no games in this data')
    expect(copy('A', starter('support', '', { manualPool: true }))).toBe('support player: no record in this role')
    expect(copy('A', starter('top', '', { windowGames: 0 }))).toBe('top player: no games in 365 days of this data')
    expect(copy('A', starter('bot', '', { player: null }))).toBe('Nobody confirmed in this spot')
  })

  it('tells what the coach wrote from the record', () => {
    const [removed, kept] = mid.lights
    const added = { championId: 'Z', games: null, lastPlayed: null, added: true as const }
    const edited = { ...mid, lights: [kept!, added], removed: [removed!] }
    // It can have a game or two, or older ones: the only thing sure is that it is no comfort pick.
    expect(copy('Z', edited)).toBe('mid player: on your list, not a comfort pick in this data')
    expect(copy('A', edited)).toBe('mid player: 2 games on it, last on Jan 1, 2030, removed by you')
    // Of a player from outside the lineups, single games are not in the file.
    expect(copy('D', { ...mid, playerId: 'other', changed: true })).toBe(
      'mid player: fewer than 2 games on it in 365 days of this data',
    )
  })
})

it('names the open roles, or says that all are', () => {
  expect(openCopy(['top', 'bot'])).toBe('Top and Bot')
  expect(openCopy(['top', 'jungle', 'mid', 'bot', 'support'])).toBe('every role')
})
