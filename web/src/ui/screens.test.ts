import { expect, it } from 'vitest'
import { addressOf, screenOf, titleOf } from './screens.ts'

it('every screen has an address with its name, and the old ones still open', () => {
  expect([addressOf('crew'), addressOf('flight-plan')]).toEqual(['#lineups', '#staff-sheet'])
  expect([screenOf('#lineups'), screenOf('#crew')]).toEqual(['crew', 'crew'])
  expect([screenOf('#staff-sheet'), screenOf('#flight-plan')]).toEqual(['flight-plan', 'flight-plan'])
  expect([screenOf('#first-selection'), screenOf(''), screenOf('#toString')]).toEqual(['scout', 'runway', 'runway'])
  expect([titleOf('crew'), titleOf('flight-plan')]).toEqual(['Lineups', 'Staff sheet'])
})
