import { useState } from 'react'
import type { Planner } from '../../data/planner.ts'
import { Confirm } from '../../ui/Confirm.tsx'
import { lossCopy } from '../pool/copy.ts'
import type { Plan } from '../runway/plan.ts'
import type { Session } from '../runway/useSession.ts'
import { isOriginal } from './saved.ts'

interface Props {
  session: Session
  planner: Planner
  className?: string
}

/** The two teams, when they are not the ones the app opens with. */
export const matchupOf = ({ teams }: Plan, planner: Planner): string | null =>
  teams.us === 0 && teams.them === 1
    ? null
    : `${planner.teams[teams.us]!.name} against ${planner.teams[teams.them]!.name}`

/** The only action that takes everything: pools, lineups and series. It says what before doing it. */
export function BackToOriginal({ session, planner, className = 'link' }: Props) {
  const [asking, setAsking] = useState(false)
  const { crew, series } = session.history.present
  const matchup = matchupOf(session.history.present, planner)
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={isOriginal(session.history.present, planner)}
        onClick={() => setAsking(true)}
      >
        Back to the original data
      </button>
      {asking && (
        <Confirm
          title="Back to the original data?"
          action="Remove everything of mine"
          cancel="Keep it"
          onClose={() => setAsking(false)}
          onConfirm={() => {
            session.setFocus(null)
            session.setTurn(null)
            session.setGame(0)
            session.dispatch({ type: 'original' })
          }}
        >
          <p>
            <strong>{lossCopy(crew, series, matchup)}</strong> It also erases what this browser had saved.
          </p>
          <p>Undo brings it back for as long as this page stays open.</p>
        </Confirm>
      )}
    </>
  )
}
