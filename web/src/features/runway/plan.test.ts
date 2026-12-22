import { describe, expect, it } from 'vitest'
import { examplePlanner } from '../../data/example.ts'
import { play } from '../../engine/fixtures.ts'
import { clearSlot, playedBefore, type Series } from '../../engine/series.ts'
import { exampleCopy } from './copy.ts'
import { exampleState, planReducer, startPlan, versionOf, versionsOf, type PlanAction } from './plan.ts'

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

describe('two plans of the same series', () => {
  const pick = (championId: string): PlanAction => ({
    type: 'series',
    series: play([[1, 'us', 'pick', championId, 'mid']]),
  })
  const two = run([pick('A'), { type: 'version', to: 'b' }, pick('B')])
  const picked = (series: Series | null) => [...playedBefore(series!, 1).keys()]

  it('start equal, and then each one goes its way', () => {
    const copy = run([pick('A'), { type: 'version', to: 'b' }]).present
    expect(versionsOf(copy).a).toBe(versionsOf(copy).b)
    const { a, b } = versionsOf(two.present)
    expect([picked(a), picked(b), versionOf(two.present)]).toEqual([['A'], ['B'], 'b'])
  })

  it('change places without losing anything, one step of Undo at a time', () => {
    const back = reduce(two, { type: 'version', to: 'a' })
    expect(picked(back.present.series)).toEqual(['A'])
    expect(versionsOf(back.present)).toEqual(versionsOf(two.present))
    expect(reduce(back, { type: 'version', to: 'a' })).toBe(back)
    expect(reduce(back, { type: 'undo' }).present).toBe(two.present)
  })

  it('have the same games, and the same players', () => {
    const three = reduce(two, { type: 'format', format: 'bo3' }).present
    expect([three.series.games.length, three.twin!.series.games.length]).toEqual([3, 3])
    expect(reduce(two, { type: 'reset-series' }).present.twin).toBe(two.present.twin)
  })

  it('end with the one that is open, or with the matchup', () => {
    const alone = reduce(two, { type: 'drop-twin' })
    expect([picked(alone.present.series), versionOf(alone.present)]).toEqual([['B'], 'a'])
    expect(reduce(alone, { type: 'undo' }).present).toBe(two.present)
    expect(reduce(two, { type: 'team', side: 'us', index: 1 }).present.twin).toBeUndefined()
  })
})

describe('the staff notes', () => {
  const write = (text: string): PlanAction => ({ type: 'notes', text })

  it('are one step of Undo while somebody goes on writing', () => {
    const history = run([{ type: 'example' }, write('B'), write('Ba'), write('Ban Vi')])
    expect(history.past).toHaveLength(2)
    expect(history.present.notes).toBe('Ban Vi')
    expect(reduce(history, { type: 'undo' }).present.notes).toBeUndefined()
    const later = run([{ type: 'format', format: 'bo3' }, write('Ban Azir')], history)
    expect(reduce(later, { type: 'undo' }).present.notes).toBe('Ban Vi')
  })

  it('leave no trace when everything written is erased', () => {
    const erased = run([write('B'), write('')])
    expect(erased.past).toHaveLength(0)
    expect(erased.present).toBe(startPlan().present)
  })

  it('are about one matchup: another opponent starts without them, and Undo brings them back', () => {
    const history = run([write('Ban Vi'), { type: 'team', side: 'us', index: 1 }])
    expect(history.present.notes).toBeUndefined()
    expect(reduce(history, { type: 'undo' }).present.notes).toBe('Ban Vi')
    expect(run([write('Ban Vi'), { type: 'version', to: 'b' }]).present.notes).toBe('Ban Vi')
  })
})
