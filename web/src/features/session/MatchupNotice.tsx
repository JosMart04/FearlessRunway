import { countPlaced } from '../../engine/editing.ts'
import { lineupsOf, wasErased } from '../runway/plan.ts'
import type { Session } from '../runway/useSession.ts'
import { matchupCopy } from '../scout/matchup.ts'

/** The last step changed the teams, here or in another screen: that also emptied the series. */
export function MatchupNotice({ session }: { session: Session }) {
  const { history, teams, dispatch, justOpened } = session
  const plan = history.present
  const before = history.past.at(-1)
  if (before === undefined || before.teams === plan.teams || wasErased(history) || justOpened) return null
  return (
    <p className="notice notice--example" role="status">
      {matchupCopy(lineupsOf(teams, plan), countPlaced(before.series.games), {
        notes: before.notes !== undefined,
        twin: before.twin !== undefined,
      })}{' '}
      <button type="button" className="link" onClick={() => dispatch({ type: 'undo' })}>
        Undo
      </button>
    </p>
  )
}
