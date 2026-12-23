import { describe, expect, it } from 'vitest'
import { examplePlanner as planner, idOf } from '../../data/example.ts'
import { examplePlayers } from '../../data/example-players.ts'
import { playersById } from '../../data/players.ts'
import { exampleSeries } from '../../engine/example.ts'
import { workCopy } from '../pool/copy.ts'
import { lineupsOf, planReducer, startPlan, type Plan } from '../runway/plan.ts'
import { check, stepFor, type Incoming } from './incoming.ts'
import { MAX_LENGTH, write } from './saved.ts'

const known = { planner, players: playersById(examplePlayers) }
const { present: original } = startPlan()
const series = exampleSeries(lineupsOf(planner.teams, original))
const theirs: Plan = {
  ...original,
  series,
  example: series,
  notes: 'Ban Vi first.',
  crew: { seats: {}, notes: { 'example-quillon:top': [{ championId: idOf('Gnar'), change: 'added', marked: false }] } },
}
const mine: Plan = { ...original, notes: 'Mine.' }
const textOf = (plan: Plan, game = 0) => write({ plan, game }, planner)
const opened = (text: string) => {
  const incoming = check(text, known)
  if ('problem' in incoming) throw new Error(incoming.problem)
  return incoming
}

describe('what somebody brings', () => {
  it('opens whole, on the game that was on their screen', () => {
    expect(check(textOf(theirs, 2), known)).toEqual({ work: { plan: theirs, game: 2 }, doubles: [] })
  })

  it('is refused whole when one part of it is wrong, instead of opening the rest', () => {
    const wrong = { ...JSON.parse(textOf(theirs)), notes: 'x'.repeat(601) }
    expect(check(JSON.stringify(wrong), known)).toEqual({ problem: 'notes' })
    expect(check(textOf(theirs) + ' '.repeat(MAX_LENGTH), known)).toEqual({ problem: 'size' })
  })

  it('with somebody in two spots comes with who, and already settled for who says yes', () => {
    const twice = { ...JSON.parse(textOf(theirs)), lineups: { 'Harbor:bot': 'example-cindral' } }
    const { work, doubles } = opened(JSON.stringify(twice))
    expect(doubles).toEqual([{ person: 'example-cindral', spots: ['Harbor:bot', 'Summit:bot'] }])
    expect(work.plan.crew.seats).toEqual({ 'Harbor:bot': 'example-cindral', 'Summit:bot': 'example-ferrowe' })
  })

  it('is not called yours', () => {
    expect(workCopy(theirs.crew, original.series, null, theirs, '')).toBe('notes on 1 player and staff notes')
    expect(workCopy(theirs.crew, original.series, null, theirs)).toBe('your notes on 1 player and your staff notes')
  })
})

describe('a shared plan never takes the place of anything without asking', () => {
  const incoming: Incoming = opened(textOf(theirs, 2))
  const at = (plan: Plan, game = 0) => ({ plan, game })

  it('opens at once only when there is nothing to lose', () => {
    expect(stepFor(incoming, at(original), false, planner)).toBe('open')
    // Another game on the screen is not work.
    expect(stepFor(incoming, at(original, 3), false, planner)).toBe('open')
  })

  it('asks when there is work on the screen, saved or not, and when the browser keeps something else', () => {
    expect(stepFor(incoming, at(mine), true, planner)).toBe('ask')
    expect(stepFor(incoming, at(mine), false, planner)).toBe('ask')
    // What could not be read left the original data on the screen, and it is still saved.
    expect(stepFor(incoming, at(original), true, planner)).toBe('ask')
  })

  it('asks before it moves anybody of a spot, also with nothing to lose', () => {
    const doubles = [{ person: 'example-cindral', spots: ['Harbor:bot', 'Summit:bot'] }]
    expect(stepFor({ ...incoming, doubles }, at(original), false, planner)).toBe('ask')
  })

  it('has nothing to ask about the plan that is already here, whatever game is open', () => {
    expect(stepFor(incoming, at(theirs, 4), true, planner)).toBe('same')
  })

  it('opened over other work, Undo brings back exactly what was there', () => {
    const reduce = planReducer(planner.teams, known.players)
    const after = reduce(startPlan(mine), { type: 'open', plan: incoming.work.plan })
    expect(textOf(after.present)).toBe(textOf(theirs))
    expect(textOf(reduce(after, { type: 'undo' }).present)).toBe(textOf(mine))
  })
})
