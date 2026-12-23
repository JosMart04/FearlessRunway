import type { Scout, TeamReport, Tendency } from '../../data/scout.ts'
import { countOf, halvesOf, rateOf } from '../../engine/scout.ts'
import { percent } from '../../ui/format.ts'
import { Copy, Term } from '../../ui/Term.tsx'
import { AfterResult } from './AfterResult.tsx'
import {
  answerCopy,
  assignedLast,
  changeCopy,
  isAssigned,
  leagueCopy,
  luckCaution,
  noTendencyCopy,
  oneOpponentCopy,
  patternParts,
  rosterCaution,
  sampleParts,
  strongLuckParts,
  weakLuckCopy,
  type NameOf,
} from './copy.ts'
import { Caution } from './Caution.tsx'
import { LightsTheyBan } from './LightsTheyBan.tsx'
import type { BanToOpen } from './opening.ts'
import { RunwayLink } from './RunwayLink.tsx'
import { Season } from './Season.tsx'
import type { Subject } from './subject.ts'

interface Props {
  scout: Scout
  subject: Subject
  nameOf: NameOf
  /** Inside another block: one heading level down. */
  nested?: boolean
  onEvidence: (tendency: Tendency) => void
  onOpen: (ban: BanToOpen) => void
}

/** What repeats. Only strong tendencies answer the question; the rest go apart and smaller. */
export function Tendencies({ scout, subject, nameOf, nested, onEvidence, onOpen }: Props) {
  const { team, side } = subject
  const Title = nested ? 'h3' : 'h2'
  const Part = nested ? 'h4' : 'h3'
  const id = `repeat-${side}`
  const ordered = assignedLast(team.tendencies)
  const strong = ordered.filter(({ strength }) => strength === 'strong')
  const lean = ordered.filter(({ strength }) => strength === 'lean')
  const [first] = strong
  const main = first && !isAssigned(first) ? first : null
  const others = main ? strong.slice(1) : strong
  const nothing = noTendencyCopy(team, scout)

  /** The number is the way to its list, and makes the whole line a button. */
  const sample = (tendency: Tendency, short = false) => {
    const [times, total] = countOf(tendency)
    return (
      <>
        <button
          type="button"
          className="proof"
          aria-label={`${times}, see these games`}
          onClick={() => onEvidence(tendency)}
        >
          {times}
        </button>{' '}
        <Copy parts={sampleParts(short ? 'side' : tendency.kind, total)} />
      </>
    )
  }

  return (
    <section className="question" aria-labelledby={id}>
      <Title id={id} className="question__title">
        Which tendencies repeat most?
      </Title>
      {main ? (
        <div className="lead stretched">
          <p className="answer">{answerCopy(team.name, main, countOf(main), nameOf)}</p>
          <Caution notes={[rosterCaution(team), luckCaution(team)]} />
          <p className="sample">
            {sample(main)}. <Term id="league">League</Term>
            {leagueCopy(main.league).slice('League'.length)}.
          </p>
          <OneOpponent {...{ tendency: main, team, scout }} />
          <Season entry={main} firstHalf={team.firstHalf} />
          <Halves tendency={main} firstHalf={team.firstHalf} />
          {main.kind === 'ban' && (
            <RunwayLink championId={main.subject} subject={subject} onOpen={onOpen} />
          )}
        </div>
      ) : (
        <>
          <p className="answer">{nothing?.title}</p>
          <p className="sample">{nothing?.detail}</p>
        </>
      )}

      {others.length > 0 && (
        <ul className="repeats">
          {others.map((tendency) => (
            <li key={`${tendency.kind}-${tendency.subject}`} className="repeat stretched">
              <p className="repeat__rate">{percent(rateOf(countOf(tendency)))}</p>
              <div className="repeat__body">
                <Part className="repeat__title">
                  <Copy parts={patternParts(tendency, nameOf)} />
                </Part>
                <p className="repeat__sample">
                  {sample(tendency)}. {leagueCopy(tendency.league)}
                </p>
                <AfterResult {...{ tendency, scout, subject }} />
                <OneOpponent {...{ tendency, team, scout }} />
                <Season entry={tendency} firstHalf={team.firstHalf} />
                {tendency.change && <Halves tendency={tendency} firstHalf={team.firstHalf} />}
                {tendency.kind === 'ban' && (
                  <RunwayLink championId={tendency.subject} subject={subject} onOpen={onOpen} />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {strong.length > 0 && (
        <p className="luck">
          <Copy parts={strongLuckParts(scout, team)} />
        </p>
      )}

      {lean.length > 0 && (
        <div className="weaker">
          <Part className="weaker__name">
            <Term id="weaker">Weaker signals</Term>
          </Part>
          <p>{weakLuckCopy(team)}</p>
          <ul>
            {lean.map((tendency) => {
              const [first, second] = halvesOf(tendency, team.firstHalf)
              return (
                <li key={`${tendency.kind}-${tendency.subject}`} className="stretched">
                  <span className="weaker__title">
                    <Copy parts={patternParts(tendency, nameOf)} />
                    {tendency.change && (
                      <>
                        . {changeCopy(tendency.change)}: {percent(rateOf(first))}, {first[0]} of {first[1]},
                        then {percent(rateOf(second))}, {second[0]} of {second[1]}
                      </>
                    )}
                    <OneOpponent {...{ tendency, team, scout }} />
                  </span>
                  <span>
                    {percent(rateOf(countOf(tendency)))}, {sample(tendency, true)}
                  </span>
                  <span>{leagueCopy(tendency.league)}</span>
                  <AfterResult {...{ tendency, scout, subject }} />
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <LightsTheyBan
        {...{ scout, subject, nameOf, onEvidence, onOpen }}
        Title={Part}
      />
    </section>
  )
}

function OneOpponent({ tendency, team, scout }: { tendency: Tendency; team: TeamReport; scout: Scout }) {
  const text = oneOpponentCopy(tendency, team, scout)
  return text && <strong className="one-opponent">{text}</strong>
}

/** The rate of each half under its lights. When they are far apart, that comes first. */
function Halves({ tendency, firstHalf }: { tendency: Tendency; firstHalf: number }) {
  const halves = halvesOf(tendency, firstHalf)
  return (
    <p className="halves">
      {halves.map((half, index) => (
        <span key={index} style={{ flexGrow: half[1] }}>
          {index === 1 && tendency.change ? (
            <strong>{changeCopy(tendency.change)}: </strong>
          ) : (
            `${index ? 'Second' : 'First'} half: `
          )}
          {percent(rateOf(half))}, {half[0]} of {half[1]}
        </span>
      ))}
    </p>
  )
}
