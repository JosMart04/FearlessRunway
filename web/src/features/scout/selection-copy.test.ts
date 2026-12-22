import { expect, it } from 'vitest'
import { edgeCopy, teamEdgeCopy } from './selection-copy.ts'

it('says what the season shows, and never what to choose', () => {
  expect(edgeCopy({ side: 0, order: 0 })).toBe('No clear edge in either one.')
  expect(edgeCopy({ side: 1, order: 0 })).toBe('Blue side won clearly more. No clear edge in the draft order.')
  expect(edgeCopy({ side: 0, order: -1 })).toBe('Picking second won clearly more. No clear edge in the side.')
  expect(edgeCopy({ side: -1, order: 1 })).toBe('Red side won clearly more. Picking first won clearly more.')
  expect(teamEdgeCopy({ side: 0, order: 0 })).toBe('no clear edge in either one')
  for (const side of [-1, 0, 1] as const) {
    for (const order of [-1, 0, 1] as const) {
      expect(edgeCopy({ side, order })).not.toMatch(/choose|should|better|because|pick blue|take/i)
    }
  }
})
