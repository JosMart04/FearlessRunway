import type { Planner } from '../../data/planner.ts'
import type { Count, Scout, TeamReport } from '../../data/scout.ts'
import { rateOf } from '../../engine/scout.ts'
import type { Team } from '../../engine/types.ts'
import { notCoveredCopy } from '../../ui/coverage.ts'
import { percent, ROLE_NAMES } from '../../ui/format.ts'
import { Term } from '../../ui/Term.tsx'
import { continuityCopy, STAGES, starterCopy } from './copy.ts'

interface Props {
  scout: Scout
  team: TeamReport
  lineup: Team
  planner: Planner
}

const list = new Intl.ListFormat('en-US')
/** Fewer picks than this are only counted. */
const ENOUGH = 10

/** Who is still there, and what each player brings. Never added to the habits of the team. */
export function Continuity({ scout, team, lineup, planner }: Props) {
  const { title, detail } = continuityCopy(team, scout)
  const own = (count: Count) =>
    count[1] >= ENOUGH ? `${percent(rateOf(count))} of ${count[1]}` : `${count[0]} of ${count[1]}`

  return (
    <section className="part" id="starters" aria-labelledby="starters-title">
      <div className="part__head">
        <h2 id="starters-title" className="part__title">
          {title}
        </h2>
        {team.games.length > 0 && (
          <span className="stay" aria-hidden="true">
            {team.starters.map((starter, index) => (
              <i key={index} className={starter.stays ? 'stay__lit' : undefined} />
            ))}
          </span>
        )}
        <p>{detail}</p>
      </div>
      <ul className="who">
        {lineup.starters.map((starter, index) => {
          const report = team.starters[index]!
          return (
            <li key={starter.role} className={report.stays ? 'who__stays' : undefined}>
              <span>{ROLE_NAMES[starter.role]}</span>
              <strong>{starter.player ?? 'Open spot'}</strong>
              <small>
                {team.games.length > 0
                  ? starterCopy(report, starter, team.games.length)
                  : starter.player === null && 'Not confirmed yet'}
              </small>
            </li>
          )
        })}
      </ul>
      <details className="roles">
        <summary>Comfort picks of each player as a series goes on</summary>
        <ul className="players">
          <li className="players__names">
            <span>
              <Term id="comfort">Comfort picks</Term>, and the same role in {list.format(planner.leagues)}
            </span>
            {STAGES.map((stage) => (
              <span key={stage} aria-hidden="true">
                {stage}
              </span>
            ))}
          </li>
          {lineup.starters.map((starter, index) => {
            const { record } = team.starters[index]!
            return (
              <li key={starter.role}>
                <p className="players__who">
                  <span className="players__role">{ROLE_NAMES[starter.role]}</span>{' '}
                  <strong>{starter.player ?? 'Open spot'}</strong>
                  {record && record.role !== starter.role && (
                    <span className="players__status">Record as {record.role}, the usual role</span>
                  )}
                </p>
                {record && record.comfort.some(([, picks]) => picks > 0) ? (
                  record.comfort.map((count, stage) => (
                    <p key={stage} className="players__cell">
                      <span className="visually-hidden">{STAGES[stage]}: </span>
                      {count[1] === 0 ? 'No picks' : own(count)}
                      <small>
                        role {percent(rateOf(record.roleComfort[stage]!))} of {record.roleComfort[stage]![1]}
                      </small>
                    </p>
                  ))
                ) : (
                  <p className="players__none">
                    {starter.changed
                      ? 'You put this player here. The report has no games by stage for this spot.'
                      : starter.player === null
                      ? 'Nobody to report on yet.'
                      : starter.recordedGames === 0
                        ? `No games in this data. ${notCoveredCopy(planner.coverage)}`
                        : 'Not enough games in this data in the last 365 days.'}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      </details>
    </section>
  )
}
