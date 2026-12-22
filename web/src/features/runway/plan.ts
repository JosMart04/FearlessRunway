import type { Player } from '../../data/players.ts'
import { rosterOf, UNCHANGED, type Crew } from '../../engine/crew.ts'
import { setFormat } from '../../engine/editing.ts'
import { exampleSeries } from '../../engine/example.ts'
import { commit, redo, startHistory, undo, type History } from '../../engine/history.ts'
import { createSeries, type Format, type Series } from '../../engine/series.ts'
import type { Lineups, RecordLight, Side, Team } from '../../engine/types.ts'

export interface Plan {
  /** Position of each lineup in the list of teams. */
  teams: Record<Side, number>
  series: Series
  /** What the example rule filled in, if the series started from it. Kept until it is reset. */
  example: Series | null
  /** What the coach changed about the players. No change of the series touches it. */
  crew: Crew
}

export type PlanAction =
  | { type: 'series'; series: Series }
  | { type: 'format'; format: Format }
  | { type: 'reset-series' }
  | { type: 'example' }
  | { type: 'team'; side: Side; index: number }
  | { type: 'crew'; crew: Crew }
  /** What a file holds takes the place of everything, in one step. */
  | { type: 'open'; plan: Plan }
  /** Everything the coach did goes away: series, pools and lineups. */
  | { type: 'original' }
  | { type: 'undo' }
  | { type: 'redo' }

/** An example stops being what the rule filled in with the first change of the series. */
export type ExampleState = 'none' | 'original' | 'edited'

export const exampleState = ({ example, series }: Plan): ExampleState => {
  if (!example) return 'none'
  return example === series ? 'original' : 'edited'
}

const ORIGINAL: Plan = {
  teams: { us: 0, them: 1 },
  series: createSeries(),
  example: null,
  crew: UNCHANGED,
}

export const startPlan = (plan: Plan = ORIGINAL): History<Plan> => startHistory(plan)

/** The last thing that happened was going back to the original data. */
export const wasErased = ({ past, present }: History<Plan>) => present === ORIGINAL && past.length > 0

export const lineupsOf = (teams: Team[], plan: Pick<Plan, 'teams'>): Lineups => ({
  us: teams[plan.teams.us]!,
  them: teams[plan.teams.them]!,
})

export const planReducer =
  (teams: Team<RecordLight>[], players: ReadonlyMap<string, Player> | null = null) =>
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
        const lineups = lineupsOf(rosterOf(teams, plan.crew, players), plan)
        const example = exampleSeries(lineups, plan.series.format)
        return commit(history, { ...plan, series: example, example })
      }
      case 'team': {
        // Choosing the other side's team swaps them. A new matchup is a new series.
        const other = action.side === 'us' ? 'them' : 'us'
        const swapped = plan.teams[other] === action.index ? plan.teams[action.side] : plan.teams[other]
        const next = { [action.side]: action.index, [other]: swapped } as Plan['teams']
        return commit(history, {
          ...plan,
          teams: next,
          series: createSeries(plan.series.format),
          example: null,
        })
      }
      case 'crew':
        return action.crew === plan.crew ? history : commit(history, { ...plan, crew: action.crew })
      case 'open':
        return commit(history, action.plan)
      case 'original':
        return commit(history, ORIGINAL)
    }
  }
