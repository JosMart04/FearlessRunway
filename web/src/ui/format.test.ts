import { expect, it } from 'vitest'
import { baselineCopy } from '../features/runway/copy.ts'
import { examplePlanner as planner } from '../data/example.ts'
import { daysCopy } from './format.ts'

it('a year that the season has said is not said again, and any other one is', () => {
  expect(daysCopy('2026-01-26', '2026-10-03', 'LCS 2026')).toBe('Jan 26 to Oct 3')
  expect(daysCopy('2025-12-28', '2026-03-01', 'LCS 2026')).toBe('Dec 28, 2025 to Mar 1')
  expect(daysCopy('2026-01-26', '2026-10-03', 'Example League')).toBe('Jan 26, 2026 to Oct 3, 2026')
})

it('leagues of one season say it once', () => {
  const said = (...leagues: string[]) => baselineCopy('mid', { ...planner, leagues }).match(/players?, (.*)\)/)![1]
  expect(said('LCS 2026', 'LEC 2026')).toBe('LCS and LEC 2026')
  expect(said('LCS 2026', 'LCK 2025')).toBe('LCS 2026 and LCK 2025')
  expect(said('LCS 2026')).toBe('LCS 2026')
})

it('a median of the pools goes with the median of the games behind them, where it is known', () => {
  expect(baselineCopy('mid', planner)).toBe('League medians for Mid: 9 comfort picks, 42 games (10 players, Example League 2029).')
  // A half is rounded here, and stays whole in the file.
  expect(baselineCopy('jungle', planner, false)).toBe('League medians: 9 comfort picks, 42 games (10 players, Example League 2029).')
  // A replay does not say it, and nobody reads that it is undefined.
  const { medianGames: _, ...before } = planner.baselines.mid
  const then = { ...planner, baselines: { ...planner.baselines, mid: before } }
  expect(baselineCopy('mid', then)).toBe('League median for Mid: 9 (10 players, Example League 2029).')
})
