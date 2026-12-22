import { describe, expect, it } from 'vitest'
import { examplePlanner as planner } from '../../data/example.ts'
import { costOf, painOf, type Action } from '../../engine/decision.ts'
import { lineups, play, starter } from '../../engine/fixtures.ts'
import { runway, starterOf } from '../../engine/runway.ts'
import { createSeries, type Series } from '../../engine/series.ts'
import { costCopy, costLines, laneCopy, optionsCopy, painCopy, recordNote } from './copy.ts'

const same = (id: string) => id
const teams = lineups({ mid: 'ABCDE' }, { mid: 'AXYZWV' })
const mid = (series: Series, game = 0) => runway(series, game, 'us', starterOf(teams, 'us', 'mid'))
const lines = (series: Series, game = 0) => laneCopy(mid(series, game), planner, same)

describe('the lines next to the big number', () => {
  it('give the sample and say what the median belongs to', () => {
    expect(lines(createSeries())).toEqual(['from 40 games', 'league median 9'])
  })

  it('tell the options at the pick from the ones left now', () => {
    const picked = play([[1, 'us', 'pick', 'A', 'mid']])
    expect(lines(picked)).toEqual(['options at pick', '4 left now'])
    expect(optionsCopy(mid(picked), 0, same)).toBe(
      'mid player had 5 comfort picks to choose from when picking A. 4 are left now.',
    )
    const later = play(
      [
        [1, 'them', 'pick', 'B', 'mid'],
        [1, 'them', 'pick', 'C', 'top'],
      ],
      picked,
    )
    expect(lines(later)).toEqual(['options at pick', '2 left now'])
    expect(optionsCopy(mid(later), 0, same)).toBe(
      'mid player had 5 comfort picks to choose from when picking A. Later turns took 2 more: 2 are left now.',
    )
  })

  it('say why a pick no longer holds', () => {
    const broken = play([
      [2, 'us', 'pick', 'A', 'mid'],
      [1, 'them', 'pick', 'A', 'mid'],
    ])
    expect(lines(broken, 1)).toEqual(['A is gone:', 'played in Game 1'])
  })

  it('keep saying that there are not enough games, also after the pick', () => {
    const rookie = starter('mid', 'AB', { windowGames: 9 })
    const picked = play([[1, 'us', 'pick', 'A', 'mid']])
    expect(laneCopy(runway(createSeries(), 0, 'us', rookie), planner, same)[0]).toBe(
      'Not enough games',
    )
    expect(laneCopy(runway(picked, 0, 'us', rookie), planner, same)[0]).toBe('Not enough games')
  })
})

describe('the cost before deciding', () => {
  const action: Action = { kind: 'pick', side: 'us', championId: 'A', role: 'mid' }

  it('is said for the next game, and lists every runway with its alert', () => {
    const costs = costOf(createSeries(), teams, 0, action)
    expect(costCopy(action, costs, 0, 4, 'A')).toBe(
      'Playing A now leaves Mid with 4 comfort picks for Game 2.',
    )
    expect(costLines(costs)).toMatchObject([
      { change: '5 to 4 from Game 2', alert: { level: 'low', text: 'Low in Game 2' } },
      { change: '6 to 5 from Game 1', alert: null },
    ])
  })

  it('does not promise a cost after the last game', () => {
    expect(costCopy(action, [], 4, 4, 'A')).toBe(
      'Game 5 is the last one: playing A costs nothing later.',
    )
  })

  it('says who loses more without a contested champion', () => {
    const pain = painOf(createSeries(), teams, 0, 'A', planner.curve)
    expect(painCopy(pain, teams)).toBe(
      'Losing it costs Harbor more: 10 points of comfort chance, against 5 for Summit.',
    )
  })
})

it('does not claim more than the record shows for a player who changes role', () => {
  const player = starter('support', '', { manualPool: true, recordedGames: 99, recordedRole: 'top' })
  expect(recordNote('new-role', player)).toBe(
    '99 pro games on record, usual role top. This runway starts empty because the role is new.',
  )
})
