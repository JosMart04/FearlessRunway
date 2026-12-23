import type { Scout, Tendency } from '../../data/scout.ts'
import { countOf, halvesOf, rateOf } from '../../engine/scout.ts'
import { percent } from '../../ui/format.ts'
import { Copy } from '../../ui/Term.tsx'
import { changesCopy, patternParts, type NameOf } from './copy.ts'
import { Fold } from './Fold.tsx'
import type { Subject } from './subject.ts'

interface Props {
  scout: Scout
  subject: Subject
  nameOf: NameOf
  onEvidence: (pattern: Tendency) => void
}

/**
 * What was different in the second half of the season. It stays closed, and says first that luck alone
 * would give about as many. Every line has the league in the same half.
 */
export function Changes({ scout, subject: { team }, nameOf, onEvidence }: Props) {
  const said = changesCopy(team, scout)
  if (!said) return null
  const half = ([times, games]: readonly [number, number]) => `${percent(rateOf([times, games]))}, ${times} of ${games}`
  return (
    <Fold title={said.title} detail={said.detail} action="See what changed">
      {() => (
        <table className="changes">
          <thead>
            <tr>
              <th scope="col">Pattern</th>
              <th scope="col">First half</th>
              <th scope="col">Second half</th>
            </tr>
          </thead>
          <tbody>
            {team.changes.map((change) => {
              const own = halvesOf(change, team.firstHalf)
              return (
                <tr key={`${change.kind}-${change.subject}`}>
                  <th scope="row">
                    <Copy parts={patternParts(change, nameOf)} />
                    <button
                      type="button"
                      className="link"
                      aria-label={`See the ${countOf(change)[1]} games of this pattern`}
                      onClick={() => onEvidence(change)}
                    >
                      See the games
                    </button>
                  </th>
                  {own.map((count, index) => (
                    <td key={index}>
                      <b>{half(count)}</b>
                      <small>League {half(change.leagueHalves[index]!)}</small>
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </Fold>
  )
}
