import { setFormat } from '../../engine/editing.ts'
import { exampleSeries } from '../../engine/example.ts'
import { commit, redo, startHistory, undo, type History } from '../../engine/history.ts'
import { createSeries, type Format, type Series } from '../../engine/series.ts'
import type { Lineups, Side, Team } from '../../engine/types.ts'

export interface Plan {
  /** Position of each lineup in the list of teams. */
  teams: Record<Side, number>
  series: Series
  /** What the example rule filled in, if the series started from it. Kept until it is reset. */
  example: Series | null
}

export type PlanAction =
  | { type: 'series'; series: Series }
  | { type: 'format'; format: Format }
  | { type: 'reset-series' }
  | { type: 'example' }
  | { type: 'team'; side: Side; index: number }
  | { type: 'undo' }
  | { type: 'redo' }

/** An example stops being what the rule filled in with the first change of the series. */
export type ExampleState = 'none' | 'original' | 'edited'

export const exampleState = ({ example, series }: Plan): ExampleState => {
  if (!example) return 'none'
  return example === series ? 'original' : 'edited'
}

export const startPlan = (): History<Plan> =>
  startHistory<Plan>({ teams: { us: 0, them: 1 }, series: createSeries(), example: null })

export const lineupsOf = (teams: Team[], plan: Plan): Lineups => ({
  us: teams[plan.teams.us]!,
  them: teams[plan.teams.them]!,
})

export const planReducer =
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
        return commit(history, { ...plan, series: createSeries(plan.series.format), example: null })
      case 'example': {
        const example = exampleSeries(lineupsOf(teams, plan), plan.series.format)
        return commit(history, { ...plan, series: example, example })
      }
      case 'team': {
        // Choosing the other side's team swaps them. A new matchup is a new series.
        const other = action.side === 'us' ? 'them' : 'us'
        const swapped = plan.teams[other] === action.index ? plan.teams[action.side] : plan.teams[other]
        const next = { [action.side]: action.index, [other]: swapped } as Plan['teams']
        return commit(history, {
          teams: next,
          series: createSeries(plan.series.format),
          example: null,
        })
      }
    }
  }
