import { expect, it } from 'vitest'
import { exampleReplays } from '../../data/example-replay.ts'
import type { Replay, Replays } from '../../data/replay.ts'
import { seriesOfPlan } from './matchup.ts'

const [first, second] = exampleReplays.series as [Replay, Replay]
const having = (...lineups: Replay['lineups'][]): Replays => ({
  ...exampleReplays,
  series: lineups.map((one, index) => ({ ...(index % 2 === 0 ? first : second), lineups: one })),
})

it('finds the series of the two teams of the plan, whichever is ours', () => {
  const replays = having([2, 1], [0, 1], [7, 2])
  expect(seriesOfPlan(replays, { us: 0, them: 1 })).toBe(1)
  expect(seriesOfPlan(replays, { us: 1, them: 0 })).toBe(1)
  expect(seriesOfPlan(replays, { us: 2, them: 7 })).toBe(2)
})

it('finds nothing when they have none, or when a team is not in the lineups', () => {
  const replays = having([2, 1], [null, 0], [null, null])
  expect(seriesOfPlan(replays, { us: 0, them: 1 })).toBeNull()
  expect(seriesOfPlan(replays, { us: 0, them: 7 })).toBeNull()
})
