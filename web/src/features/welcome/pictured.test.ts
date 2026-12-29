import { expect, it } from 'vitest'
import { HAS_REAL_DATA, realData } from '../../engine/real-data.ts'
import { seriesToLoad } from '../../engine/real-opponent.ts'
import { isPictured } from './pictured.ts'

it('is only for the matchups that it names', () => {
  expect([isPictured('Cloud9', 'LYON'), isPictured('LYON', 'Cloud9'), isPictured('Harbor', 'Summit')]).toEqual([true, false, false])
})

it.skipIf(!HAS_REAL_DATA)('is true exactly where the example is the series of the picture', () => {
  const data = realData()
  const [picture] = data.replays
  const names = data.planner.teams.map(({ name }) => name)
  let count = 0
  for (const us of names) {
    for (const them of names.filter((name) => name !== us)) {
      const real = seriesToLoad(data.replays, data.teamsOf(us, them), data.lineupsOf(us, them))
      expect(isPictured(us, them), `${us} against ${them}`).toBe(real !== null && real.day === picture!.day)
      if (real) count++
    }
  }
  expect(count).toBe(10)
})
