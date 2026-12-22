import { describe, expect, it } from 'vitest'
import { examplePlanner } from '../../data/example.ts'
import { clearSlot } from '../../engine/series.ts'
import { exampleCopy } from './copy.ts'
import { exampleState, planReducer, startPlan, type PlanAction } from './plan.ts'

const reduce = planReducer(examplePlanner.teams)
const run = (actions: PlanAction[], history = startPlan()) => actions.reduce(reduce, history)
const stateAfter = (actions: PlanAction[], history = startPlan()) =>
  exampleState(run(actions, history).present)

describe('the notice of the example series', () => {
  const loaded = run([{ type: 'example' }])
  const picked = loaded.present.series.games[0]!.slots.findIndex(Boolean)
  const edit: PlanAction = {
    type: 'series',
    series: clearSlot(loaded.present.series, 0, picked),
  }

  it('is there only while an example is loaded', () => {
    expect(exampleState(startPlan().present)).toBe('none')
    expect(exampleState(loaded.present)).toBe('original')
    expect(stateAfter([{ type: 'reset-series' }], loaded)).toBe('none')
    expect(stateAfter([{ type: 'team', side: 'us', index: 1 }], loaded)).toBe('none')
  })

  it('says that it was edited from the first change, and stops when that change is undone', () => {
    expect(stateAfter([edit], loaded)).toBe('edited')
    expect(stateAfter([edit, { type: 'format', format: 'bo3' }], loaded)).toBe('edited')
    expect(stateAfter([edit, { type: 'format', format: 'bo3' }, { type: 'undo' }], loaded)).toBe('edited')
    expect(stateAfter([edit, { type: 'undo' }], loaded)).toBe('original')
    expect(stateAfter([edit, { type: 'undo' }, { type: 'redo' }], loaded)).toBe('edited')
    expect(stateAfter([edit, { type: 'example' }], loaded)).toBe('original')
  })

  it('claims the rule only for the original, and never a prediction', () => {
    const text = (state: 'original' | 'edited') => Object.values(exampleCopy(state)).join(' ')
    expect(text('original')).toBe(
      'Example series. Filled by one rule: each player takes their most-played comfort champion still free. Not a prediction or a recommendation.',
    )
    expect(text('edited')).toBe(
      'Edited example. It started as the example series and was edited. Not a prediction or a recommendation.',
    )
  })
})
