import type { ReactNode } from 'react'
import type { Count, Scout } from '../../data/scout.ts'
import { gamesByNumber, rateOf, type Stage } from '../../engine/scout.ts'
import { ROLES } from '../../engine/types.ts'
import { percent, plural, ROLE_NAMES } from '../../ui/format.ts'
import { Copy, Term } from '../../ui/Term.tsx'
import { Caution } from './Caution.tsx'
import { commonRoleCopy, rosterCaution, STAGES, stageAnswerCopy, stageLeagueParts, stageSampleCopy } from './copy.ts'
import { StageChart } from './StageChart.tsx'
import type { Subject } from './subject.ts'

interface Props {
  scout: Scout
  subject: Subject
  stages: Stage[]
  nested?: boolean
  onEvidence: (stage: number) => void
}

/** How the draft changes, whole: for our own report, inside another block. */
export function Stages(props: Props) {
  return (
    <StagesAnswer {...props}>
      <StagesTable {...props} />
    </StagesAnswer>
  )
}

type AnswerProps = Omit<Props, 'onEvidence'> & { children?: ReactNode }

/** The question of the category and its answer. It describes the team next to the league and calls nothing a habit. */
export function StagesAnswer({ scout, subject: { team, side }, stages, nested, children }: AnswerProps) {
  const Title = nested ? 'h3' : 'h2'
  const id = `change-${side}`
  const answer = stageAnswerCopy(team, stages, scout)
  const compared = answer.detail === null
  const league = team.stages.map((stage) => stage.leagueComfort)
  return (
    <section className="question" aria-labelledby={id}>
      <Title id={id} className="question__title">
        How does {side === 'them' ? "the opponent's" : 'our'} draft strategy shift in a Fearless Draft Game 3, 4, or 5
        scenario?
      </Title>
      <p className="answer">{answer.title}</p>
      {compared && <Caution notes={[rosterCaution(team)]} />}
      <p className="sample">
        {compared ? (
          <>
            {stageSampleCopy(stages)} <Copy parts={stageLeagueParts(league[0]!, league[2]!, children !== undefined)} />
          </>
        ) : (
          answer.detail
        )}
      </p>
      {compared && !children && (
        <dl className="brief__stages">
          {stages.map((stage, index) => (
            <div key={STAGES[index]}>
              <dt>{STAGES[index]}</dt>
              <dd>
                <b>{percent(rateOf(stage.comfort))}</b> League {percent(rateOf(league[index]!))}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {children}
    </section>
  )
}

/** Every number behind that answer, with the league next to each one. */
export function StagesTable({ scout, subject: { team }, stages, onEvidence }: Props) {
  const league = team.stages.map((stage) => stage.leagueComfort)
  const [, , three = 0, four = 0, five = 0] = gamesByNumber(team)
  /** Too few games give no rate, only the count. */
  const enough = (stage: Stage) => stage.games.length >= scout.rule.championGames
  const cell = (count: Count, stage: Stage, base: Count) => (
    <>
      {enough(stage) ? `${percent(rateOf(count))} of ${count[1]}` : `${count[0]} of ${count[1]}`}
      <small>
        {percent(rateOf(base))} of {base[1]}
      </small>
    </>
  )
  const isCompared = stageAnswerCopy(team, stages, scout).detail === null
  return (
    <>
      {isCompared && (
        <StageChart team={team.name} counts={stages.map((stage) => stage.comfort)} league={league} />
      )}
      {team.games.length > 0 && (
        <>
          <table className="stages">
            <thead>
              <tr>
                <th scope="col">
                  <span className="stages__league">
                    <Term id="league">League</Term> below
                  </span>
                </th>
                {STAGES.map((name) => (
                  <th key={name} scope="col">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Games</th>
                {stages.map((stage, index) => (
                  <td key={index}>
                    <button
                      type="button"
                      className="proof"
                      disabled={stage.games.length === 0}
                      onClick={() => onEvidence(index)}
                    >
                      {plural(stage.games.length, 'game')}
                    </button>
                    <small>
                      {index < 2 ? (
                        `${stage.series} series`
                      ) : (
                        <>
                          Game 3: {three}
                          <br />
                          Game 4: {four}
                          <br />
                          Game 5: {five}
                        </>
                      )}
                    </small>
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">
                  <Term id="comfort">Comfort picks</Term>
                </th>
                {stages.map((stage, index) => (
                  <td key={index}>{cell(stage.comfort, stage, league[index]!)}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">
                  Only in series that got to Game 3
                </th>
                {stages.map((stage, index) => (
                  <td key={index}>{cell(stage.reached, stage, team.stages[index]!.leagueReached)}</td>
                ))}
              </tr>
              {(['firstPick', 'lastPick'] as const).map((kind) => (
                <tr key={kind}>
                  <th scope="row">
                    Most common role of the{' '}
                    <Term id={kind === 'firstPick' ? 'first-pick' : 'last-pick'}>
                      {kind === 'firstPick' ? 'first pick' : 'last pick'}
                    </Term>
                  </th>
                  {stages.map((stage, index) => {
                    const base = team.stages[index]!
                    const common = commonRoleCopy(
                      stage[kind],
                      kind === 'firstPick' ? base.leagueFirstPick : base.leagueLastPick,
                    )
                    return (
                      <td key={index}>
                        {common.team}
                        {common.league && <small>{common.league}</small>}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <details className="roles">
            <summary>Every role, and how many different champions</summary>
            <table className="stages">
              <thead>
                <tr>
                  <th scope="col">Champions</th>
                  {STAGES.map((name) => (
                    <th key={name} scope="col">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
              <tr>
                <th scope="row">
                  Different champions in any {scout.rule.championGames} games
                </th>
                {team.stages.map((stage, index) => (
                  <td key={index}>
                    {stage.champions ?? 'Too few games'}
                    <small>
                      League {stage.leagueChampions ?? 'none'}, {plural(stage.leagueTeams, 'team')}
                    </small>
                  </td>
                ))}
              </tr>
              </tbody>
            </table>
            {(['firstPick', 'lastPick'] as const).map((kind) => (
              <table key={kind} className="stages">
                <thead>
                  <tr>
                    <th scope="col">{kind === 'firstPick' ? 'First pick' : 'Last pick'}</th>
                    {STAGES.map((name) => (
                      <th key={name} scope="col">
                        {name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ROLES.map((role, at) => (
                    <tr key={role}>
                      <th scope="row">{ROLE_NAMES[role]}</th>
                      {stages.map((stage, index) => {
                        const base = team.stages[index]!
                        const inLeague = kind === 'firstPick' ? base.leagueFirstPick : base.leagueLastPick
                        const total = (counts: number[]) => counts.reduce((sum, one) => sum + one, 0)
                        return (
                          <td key={index}>
                            {stage[kind][at]} of {total(stage[kind])}
                            <small>
                              League {percent(rateOf([inLeague[at]!, total(inLeague)]))} of {total(inLeague)}
                            </small>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </details>
          <p className="luck">
            A description, not a habit. It is one team in one season, and games of the same{' '}
            <Term id="series">series</Term> depend on each other: a gap with the league this size does
            not prove a trait of {team.name}.
          </p>
        </>
      )}
    </>
  )
}
