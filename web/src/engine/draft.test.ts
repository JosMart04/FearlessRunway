import { describe, expect, it } from 'vitest'
import { slotsOf, TURNS, turnSide } from './draft.ts'

describe('draft order', () => {
  it('has 5 bans and 5 picks per team', () => {
    expect(TURNS).toHaveLength(20)
    for (const side of ['us', 'them'] as const) {
      expect(slotsOf('ban', side, 'us')).toHaveLength(5)
      expect(slotsOf('pick', side, 'us')).toHaveLength(5)
    }
  })

  it('follows the real sequence: 3 bans each, 1-2-2-1, 2 bans each, 1-2-1', () => {
    const sequence = TURNS.map((turn) => `${turn.kind[0]}${turn.first ? 'F' : 'S'}`).join(' ')
    expect(sequence).toBe(
      'bF bS bF bS bF bS pF pS pS pF pF pS bS bF bS bF pS pF pF pS',
    )
  })

  it('gives the first turn to the team with first pick', () => {
    expect(turnSide(0, 'them')).toBe('them')
    expect(turnSide(6, 'them')).toBe('them')
    expect(turnSide(6, 'us')).toBe('us')
    // The second round of bans starts with the team that picks second.
    expect(turnSide(12, 'us')).toBe('them')
  })
})
