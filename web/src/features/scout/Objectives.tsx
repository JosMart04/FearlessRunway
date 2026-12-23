import type { Objective } from '../../data/scout.ts'
import { countOf, rateOf } from '../../engine/scout.ts'
import { percent } from '../../ui/format.ts'
import { Copy } from '../../ui/Term.tsx'
import {
  hasObjectiveHabit,
  leagueCopy,
  minuteCopy,
  objectivesCopy,
  objectivesDetailCopy,
  objectiveTerm,
} from './copy.ts'
import { Fold } from './Fold.tsx'
import type { Subject } from './subject.ts'

interface Props {
  subject: Subject
  nested?: boolean
  onEvidence: (objective: Objective) => void
}

/** Who takes the first early objectives. Context for the draft, not a block of habits. */
export function Objectives({ subject: { team, side }, nested, onEvidence }: Props) {
  if (team.objectives.length === 0) return null
  const Title = nested ? 'h3' : 'h2'
  const Name = nested ? 'h4' : 'h3'
  const id = `objectives-${side}`
  const title = objectivesCopy(team, countOf)
  const list = (
    <ul className="objectives">
      {team.objectives.map((objective) => {
        const count = countOf(objective)
        return (
          <li key={objective.objective} className="stretched">
            <Name className="objectives__name">
              First <Copy parts={[objectiveTerm(objective.objective)]} />
            </Name>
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
  )
  if (!nested && !hasObjectiveHabit(team)) {
    return (
      <Fold title={title} detail={objectivesDetailCopy(team)} action="See the three">
        {() => list}
      </Fold>
    )
  }
  return (
    <section className="part" aria-labelledby={id}>
      <div className="part__head">
        <Title id={id} className="part__title">
          {title}
        </Title>
        <p>
          Context for the draft: how often {team.name} is the first team to take each one. The league is
          at 50% because only one of two teams can.
        </p>
      </div>
      {list}
    </section>
  )
}
