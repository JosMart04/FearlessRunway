import { describe, expect, it } from 'vitest'
import { costOf } from '../../engine/decision.ts'
import { TURNS, turnSide } from '../../engine/draft.ts'
import { lineups as teams, play } from '../../engine/fixtures.ts'
import { createSeries, type Series } from '../../engine/series.ts'
import { openingOf } from './opening.ts'

const lineups = teams({ support: 'ABC' }, { top: 'XY' })
const ban = { ban: 'them', championId: 'A', side: 'us', role: 'support' } as const
const at = (series: Series, game = 0) => openingOf(ban, { series, game, lineups, name: 'Ada' })

describe('a ban of the opponent opens in Runway', () => {
  it('with its turn chosen, and nothing placed', () => {
    const { focus, turn } = at(createSeries())
    expect(focus).toEqual({ kind: 'champion', championId: 'A', side: 'us', role: 'support' })
    expect([TURNS[turn!]!.kind, turnSide(turn!, 'us')]).toEqual(['ban', 'them'])
    // The cost that Runway shows for that turn: one option, only in that game.
    const costs = costOf(createSeries(), lineups, 0, { kind: 'ban', side: 'them', championId: 'A', role: null, slot: turn! })
    expect(costs.map(({ side, role, game, from, to }) => [side, role, game, from, to])).toEqual([['us', 'support', 0, 3, 2]])
  })

  it('in the next free ban of that team', () => {
    const { turn } = at(play([[1, 'them', 'ban', 'X']]))
    expect(turn).toBe(3)
  })
})

describe('when the ban is not possible in that game, it says why', () => {
  const note = (series: Series, game?: number) => {
    const { focus, turn } = at(series, game)
    expect(turn).toBeNull()
    return focus.kind === 'champion' && focus.note
  }

  it('played in an earlier game', () => {
    expect(note(play([[1, 'us', 'pick', 'A', 'support']]), 1)).toBe(
      'Summit cannot ban Ada in Game 2: it was played in an earlier game. Change that pick to be able to ban it.',
    )
  })

  it('already in the draft', () => {
    expect(note(play([[1, 'us', 'ban', 'A']]))).toBe('Summit cannot ban Ada in Game 1: it is already in this draft. Remove it first, or go to another game.')
  })

  it('no bans left', () => {
    const full = play(['1', '2', '3', '4', '5'].map((id) => [1, 'them', 'ban', id]))
    expect(note(full)).toBe('Summit has no bans left in Game 1. Remove one, or go to another game.')
  })
})
