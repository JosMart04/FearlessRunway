import type { Player } from '../../data/players.ts'
import { rosterOf, UNCHANGED, type Crew } from '../../engine/crew.ts'
import { setFormat } from '../../engine/editing.ts'
import { exampleSeries } from '../../engine/example.ts'
import { commit, redo, startHistory, undo, type History } from '../../engine/history.ts'
import { createSeries, type Format, type Series } from '../../engine/series.ts'
import type { Lineups, RecordLight, Side, Team } from '../../engine/types.ts'

export type Version = 'a' | 'b'

/** The plan that is not open, once the coach has made two of the same series. */
export interface Twin {
  series: Series
  example: Series | null
  /** Which of the two is open: the one in `Plan.series`. */
  open: Version
}

export interface Plan {
  /** Position of each lineup in the list of teams. */
  teams: Record<Side, number>
  series: Series
  /** What the example rule filled in, if the series started from it. Kept until it is reset. */
  example: Series | null
  /** What the coach changed about the players. No change of the series touches it. */
  crew: Crew
  /** For the staff, about this matchup. Plain text, and missing when there is none. */
  notes?: string
  /** Missing while there is only one plan. */
  twin?: Twin
}

export type PlanAction =
  | { type: 'series'; series: Series }
  | { type: 'format'; format: Format }
  | { type: 'reset-series' }
  /** With the series already worked out, when whoever asks for it had to look at it first. */
  | { type: 'example'; series?: Series }
  | { type: 'team'; side: Side; index: number }
  | { type: 'crew'; crew: Crew }
  /** Going on writing is the same step, so Undo takes the whole note back. */
  | { type: 'notes'; text: string }
  /** Opens the other plan. The first time, it starts as a copy of this one. */
  | { type: 'version'; to: Version }
  /** Only the plan that is open stays, as Plan A. */
  | { type: 'drop-twin' }
  /** What a file holds takes the place of everything, in one step. */
  | { type: 'open'; plan: Plan }
  /** Everything the coach did goes away: series, pools and lineups. */
  | { type: 'original' }
  | { type: 'undo' }
  | { type: 'redo' }

/** An example stops being what the rule filled in with the first change of the series. */
export type ExampleState = 'none' | 'original' | 'edited'

export const exampleState = ({ example, series }: Pick<Plan, 'example' | 'series'>): ExampleState => {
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

export const versionOf = ({ twin }: Pick<Plan, 'twin'>): Version => twin?.open ?? 'a'

/** The two plans in their order. The second is null while there is only one. */
export function versionsOf({ series, twin }: Plan): Record<Version, Series | null> {
  if (!twin) return { a: series, b: null }
  return twin.open === 'a' ? { a: series, b: twin.series } : { a: twin.series, b: series }
}

/** The same plan with other notes. An empty note is no note. */
export function withStaffNotes(plan: Plan, text: string): Plan {
  const { notes: _, ...others } = plan
  return text === '' ? others : { ...others, notes: text }
}

/** The last step was only writing notes. */
const wasWriting = ({ past, present }: History<Plan>) => {
  const before = past.at(-1)
  if (!before || before.notes === present.notes) return false
  const keys = ['teams', 'series', 'example', 'crew', 'twin'] as const
  return keys.every((key) => before[key] === present[key])
}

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
          : commit(history, {
              ...plan,
              series: setFormat(plan.series, action.format),
              // Two plans of the same series have the same games.
              ...(plan.twin && {
                twin: { ...plan.twin, series: setFormat(plan.twin.series, action.format) },
              }),
            })
      case 'reset-series':
        return commit(history, { ...plan, series: createSeries(plan.series.format), example: null })
      case 'example': {
        // Two plans of the same series have the same games: one of another format would take the other plan away.
        if (action.series && action.series.format !== plan.series.format) return history
        const lineups = lineupsOf(rosterOf(teams, plan.crew, players), plan)
        const example = action.series ?? exampleSeries(lineups, plan.series.format)
        return commit(history, { ...plan, series: example, example })
      }
      case 'team': {
        // Choosing the other side's team swaps them. A new matchup is a new series.
        const other = action.side === 'us' ? 'them' : 'us'
        const swapped = plan.teams[other] === action.index ? plan.teams[action.side] : plan.teams[other]
        const next = { [action.side]: action.index, [other]: swapped } as Plan['teams']
        // Both plans and the notes were about the other matchup.
        return commit(history, {
          teams: next,
          series: createSeries(plan.series.format),
          example: null,
          crew: plan.crew,
        })
      }
      case 'crew':
        return action.crew === plan.crew ? history : commit(history, { ...plan, crew: action.crew })
      case 'notes': {
        if (action.text === (plan.notes ?? '')) return history
        const next = withStaffNotes(plan, action.text)
        if (!wasWriting(history)) return commit(history, next)
        // Back to the text of before: the step is not one any more.
        const same = (history.past.at(-1)!.notes ?? '') === action.text
        return same ? undo(history) : { ...history, present: next, future: [] }
      }
      case 'version': {
        if (action.to === versionOf(plan)) return history
        const { series, example, twin } = plan
        return commit(history, {
          ...plan,
          ...(twin && { series: twin.series, example: twin.example }),
          twin: { series, example, open: action.to },
        })
      }
      case 'drop-twin': {
        const { twin, ...alone } = plan
        return twin ? commit(history, alone) : history
      }
      case 'open':
        return commit(history, action.plan)
      case 'original':
        return commit(history, ORIGINAL)
    }
  }
