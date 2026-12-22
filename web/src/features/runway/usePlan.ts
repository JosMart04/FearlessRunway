import { useReducer } from 'react'
import { setFormat } from '../../engine/editing.ts'
import { exampleSeries } from '../../engine/example.ts'
import { commit, redo, startHistory, undo, type History } from '../../engine/history.ts'
import { createSeries, type Format, type Series } from '../../engine/series.ts'
import type { Lineups, Side, Team } from '../../engine/types.ts'

export interface Plan {
  /** Position of each lineup in the list of teams. */
  teams: Record<Side, number>
  series: Series
  /** The series started from the example rule. It stays marked until it is reset. */
  example: boolean
}

export type PlanAction =
  | { type: 'series'; series: Series }
  | { type: 'format'; format: Format }
  | { type: 'reset-series' }
  | { type: 'example' }
  | { type: 'team'; side: Side; index: number }
  | { type: 'undo' }
  | { type: 'redo' }

export const lineupsOf = (teams: Team[], plan: Plan): Lineups => ({
  us: teams[plan.teams.us]!,
  them: teams[plan.teams.them]!,
})

const reducer =
  (teams: Team[]) =>
  (history: History<Plan>, action: PlanAction): History<Plan> => {
    const plan = history.present
    switch (action.type) {
      case 'undo':
        return undo(history)
      case 'redo':
        return redo(history)
      case 'series':
        return action.series === plan.series
          ? history
          : commit(history, { ...plan, series: action.series })
      case 'format':
        return action.format === plan.series.format
          ? history
          : commit(history, { ...plan, series: setFormat(plan.series, action.format) })
      case 'reset-series':
        return commit(history, {
          ...plan,
          series: createSeries(plan.series.format),
          example: false,
        })
      case 'example':
        return commit(history, {
          ...plan,
          series: exampleSeries(lineupsOf(teams, plan), plan.series.format),
          example: true,
        })
      case 'team': {
        // Choosing the other side's team swaps them. A new matchup is a new series.
        const other = action.side === 'us' ? 'them' : 'us'
        const swapped = plan.teams[other] === action.index ? plan.teams[action.side] : plan.teams[other]
        const next = { [action.side]: action.index, [other]: swapped } as Plan['teams']
        return commit(history, {
          teams: next,
          series: createSeries(plan.series.format),
          example: false,
        })
      }
    }
  }

export const usePlan = (teams: Team[]) =>
  useReducer(
    reducer(teams),
    startHistory<Plan>({ teams: { us: 0, them: 1 }, series: createSeries(), example: false }),
  )
