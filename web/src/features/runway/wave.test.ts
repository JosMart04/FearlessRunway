import { expect, it } from 'vitest'
import { examplePlanner } from '../../data/example.ts'
import { teamRunways } from '../../engine/runway.ts'
import { lineupsOf, planReducer, startPlan, type Plan } from './plan.ts'
import { waveOn, type Wave } from './wave.ts'

const reduce = planReducer(examplePlanner.teams)

const waveFrom = (plan: Plan): Wave => {
  const lineups = lineupsOf(examplePlanner.teams, plan)
  const before = plan.series.games.map((_, game) => ({
    us: teamRunways(plan.series, game, 'us', lineups),
    them: teamRunways(plan.series, game, 'them', lineups),
  }))
  return { id: 1, before, teams: plan.teams, origin: null }
}

it('goes from one state of the same series to the next, and back with Undo', () => {
  const start = startPlan()
  const example = reduce(start, { type: 'example' })
  const wave = waveFrom(start.present)
  expect(waveOn(wave, example.present)).toBe(wave)
  expect(waveOn(waveFrom(example.present), reduce(example, { type: 'undo' }).present)).not.toBeNull()
})

it('does not join series of different length, also with Undo', () => {
  const long = startPlan()
  const short = reduce(long, { type: 'format', format: 'bo3' })
  expect(waveOn(waveFrom(long.present), short.present)).toBeNull()
  expect(waveOn(waveFrom(short.present), reduce(short, { type: 'undo' }).present)).toBeNull()
})

it('does not join different matchups, also with Undo', () => {
  const start = startPlan()
  const swapped = reduce(start, { type: 'team', side: 'us', index: 1 })
  expect(waveOn(waveFrom(start.present), swapped.present)).toBeNull()
  expect(waveOn(waveFrom(swapped.present), reduce(swapped, { type: 'undo' }).present)).toBeNull()
})
