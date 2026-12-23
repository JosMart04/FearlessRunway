import type { Scout, Tendency } from '../../data/scout.ts'
import { afterResult, type Assigned } from '../../engine/selection.ts'
import { assignedCopy, byResultCopy } from './copy.ts'
import type { Subject } from './subject.ts'

interface Props {
  tendency: Tendency
  scout: Scout
  subject: Subject
}

/** For the side and the draft order: how much goes with the result of the game before. Nothing else. */
export function AfterResult({ tendency, scout, subject }: Props) {
  const caution = assignedCopy(tendency)
  const team = scout.opponents.findIndex(({ lineup }) => lineup === subject.teamIndex)
  if (caution === null || team < 0) return null
  const counts = byResultCopy(afterResult(scout.selection, team, tendency.subject as Assigned))
  return (
    <span className="after-result">
      <strong>{caution}</strong>
      <span className="after-result__counts">
        {counts.map(({ when, team: own, league }) => (
          <span key={when}>
            <b>{when}</b> {own} <small>{league}</small>
          </span>
        ))}
      </span>
    </span>
  )
}
