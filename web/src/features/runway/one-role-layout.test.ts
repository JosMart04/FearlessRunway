import { expect, it } from 'vitest'
import { layoutOf } from './one-role-layout.ts'

const MID = ['LeBlanc', 'Locke', 'Cassiopeia', 'Anivia', 'Orianna', 'Yone', 'Ryze', 'Sylas', 'Akali', 'Aurora', 'Syndra']
const UNLIT = ['Azir', 'Taliyah', 'Hwei', 'Corki', 'Viktor', 'Ahri']
const many = (count: number, name = 'Jarvan IV') => Array.from({ length: count }, () => name)

it('leaves the names lying down in the windows of a laptop, and stands them up where they would touch', () => {
  for (const width of [1366, 1440, 1536, 1920]) {
    expect(layoutOf({ width, left: MID, right: UNLIT }), `${width}`).toEqual({ isLeftTight: false, isRightTight: false, over: 0 })
  }
  expect(layoutOf({ width: 1240, left: many(19), right: UNLIT.slice(0, 3) })).toMatchObject({ isLeftTight: true, isRightTight: false })
  // A name of two words can take two lines: it is as wide as the longest of them.
  expect(layoutOf({ width: 1240, left: many(17, 'Lee Sin'), right: [] }).isLeftTight).toBe(false)
  expect(layoutOf({ width: 1240, left: many(17, 'Cassiopeia'), right: [] }).isLeftTight).toBe(true)
})

it('always leaves room to press a champion, whatever the staff has added', () => {
  expect(layoutOf({ width: 1240, left: many(23), right: UNLIT }).over).toBe(0)
  const over = layoutOf({ width: 1240, left: many(50), right: UNLIT }).over
  expect(over).toBeGreaterThan(20)
  expect(over).toBeLessThan(30)
})
