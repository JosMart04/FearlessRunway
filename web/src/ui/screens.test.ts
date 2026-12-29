import { expect, it } from 'vitest'
import { addressOf, addressOfRole, roleIn, screenOf, titleOf } from './screens.ts'

it('every screen has an address with its name, and the old ones still open', () => {
  expect([addressOf('crew'), addressOf('flight-plan')]).toEqual(['#lineups', '#staff-sheet'])
  expect([screenOf('#lineups'), screenOf('#crew')]).toEqual(['crew', 'crew'])
  expect([screenOf('#staff-sheet'), screenOf('#flight-plan')]).toEqual(['flight-plan', 'flight-plan'])
  expect([screenOf('#first-selection'), screenOf(''), screenOf('#toString')]).toEqual(['scout', 'runway', 'runway'])
  // A role of ours is a place inside Runway. Whatever else comes after it is not one, like a plan in a link.
  expect([addressOfRole('mid'), screenOf('#runway/mid'), roleIn('#runway/mid')]).toEqual(['#runway/mid', 'runway', 'mid'])
  expect(['', '#runway', '#runway/', '#runway/adc', '#plan=3.abc', '#scout/mid'].map(roleIn)).toEqual([null, null, null, null, null, null])
  expect([titleOf('crew'), titleOf('flight-plan')]).toEqual(['Lineups', 'Staff sheet'])
})
