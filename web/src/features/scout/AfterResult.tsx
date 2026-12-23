import type { Scout, Tendency } from '../../data/scout.ts'
import { assignedCopy, byResultCopy, resultsOf } from './copy.ts'
import type { Subject } from './subject.ts'

interface Props {
  tendency: Tendency
  scout: Scout
  subject: Subject
}

/**
 * For the side and the draft order: the three counts, by the result of the game before. It says that they
 * go together only when they do.
 */
export function AfterResult({ tendency, scout, subject }: Props) {
  const results = resultsOf(tendency, subject.team.name, scout)
  if (!results) return null
  const caution = assignedCopy(tendency, results, scout.rule)
  return (
    <span className="after-result">
      {caution && <strong>{caution}</strong>}
      <span className="after-result__counts">
        {byResultCopy(results).map(({ when, team: own, league }) => (
          <span key={when}>
            <b>{when}</b> {own} <small>{league}</small>
          </span>
        ))}
      </span>
    </span>
  )
}
