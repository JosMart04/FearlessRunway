import type { Objective, TeamReport } from '../../data/scout.ts'
import { countOf, rateOf } from '../../engine/scout.ts'
import { percent } from '../../ui/format.ts'
import { Copy } from '../../ui/Term.tsx'
import { leagueCopy, minuteCopy, objectivesCopy, objectiveTerm } from './copy.ts'

interface Props {
  team: TeamReport
  onEvidence: (objective: Objective) => void
}

/** Who takes the first early objectives. Context for the draft, not a block of habits. */
export function Objectives({ team, onEvidence }: Props) {
  if (team.objectives.length === 0) return null
  return (
    <section className="part" aria-labelledby="objectives-title">
      <div className="part__head">
        <h2 id="objectives-title">{objectivesCopy(team, countOf)}</h2>
        <p>
          Context for the draft: how often {team.name} is the first team to take each one. The league is
          at 50% because only one of two teams can.
        </p>
      </div>
      <ul className="objectives">
        {team.objectives.map((objective) => {
          const count = countOf(objective)
          return (
            <li key={objective.objective} className="stretched">
              <h3>
                First <Copy parts={[objectiveTerm(objective.objective)]} />
              </h3>
              <p className="objectives__rate">{percent(rateOf(count))}</p>
              <span className="meter" aria-hidden="true">
                <i style={{ width: `${100 * rateOf(count)}%` }} />
              </span>
              <p>
                <button
                  type="button"
                  className="proof"
                  aria-label={`${count[0]}, see these games`}
                  onClick={() => onEvidence(objective)}
                >
                  {count[0]}
                </button>{' '}
                of {count[1]} games. {leagueCopy(objective.league)}.
              </p>
              <p>{minuteCopy(objective)}</p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
