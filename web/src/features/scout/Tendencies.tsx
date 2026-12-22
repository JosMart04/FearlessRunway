import type { Scout, TeamReport, Tendency } from '../../data/scout.ts'
import { countOf, halvesOf, rateOf } from '../../engine/scout.ts'
import type { Lineups } from '../../engine/types.ts'
import { percent } from '../../ui/format.ts'
import { Copy, Term } from '../../ui/Term.tsx'
import type { Focus } from '../runway/focus.ts'
import {
  answerCopy,
  changeCopy,
  leagueCopy,
  noTendencyCopy,
  patternParts,
  sampleParts,
  strongLuckParts,
  weakLuckCopy,
  type NameOf,
} from './copy.ts'
import { RunwayLink } from './RunwayLink.tsx'
import { Season } from './Season.tsx'

interface Props {
  scout: Scout
  team: TeamReport
  lineups: Lineups
  nameOf: NameOf
  onEvidence: (tendency: Tendency) => void
  onOpen: (focus: Focus) => void
}

/** What repeats. Only strong tendencies answer the question; the rest go apart and smaller. */
export function Tendencies({ scout, team, lineups, nameOf, onEvidence, onOpen }: Props) {
  const strong = team.tendencies.filter(({ strength }) => strength === 'strong')
  const lean = team.tendencies.filter(({ strength }) => strength === 'lean')
  const [main, ...others] = strong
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
    <section className="question" aria-labelledby="question-repeat">
      <h2 id="question-repeat">Which tendencies repeat most?</h2>
      {main ? (
        <div className="lead stretched">
          <p className="answer">{answerCopy(team.name, main, countOf(main), nameOf)}</p>
          <p className="sample">
            {sample(main)}. <Term id="league">League</Term>
            {leagueCopy(main.league).slice('League'.length)}.
          </p>
          <Season entry={main} firstHalf={team.firstHalf} />
          <Halves tendency={main} firstHalf={team.firstHalf} />
          {main.kind === 'ban' && (
            <RunwayLink championId={main.subject} lineups={lineups} onOpen={onOpen} />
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
                <h3>
                  <Copy parts={patternParts(tendency, nameOf)} />
                </h3>
                <p className="repeat__sample">
                  {sample(tendency)}. {leagueCopy(tendency.league)}
                </p>
                <Season entry={tendency} firstHalf={team.firstHalf} />
                {tendency.change && <Halves tendency={tendency} firstHalf={team.firstHalf} />}
                {tendency.kind === 'ban' && (
                  <RunwayLink championId={tendency.subject} lineups={lineups} onOpen={onOpen} />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {main && (
        <p className="luck">
          <Copy parts={strongLuckParts(scout, team)} />
        </p>
      )}

      {lean.length > 0 && (
        <div className="weaker">
          <h3>
            <Term id="weaker">Weaker signals</Term>
          </h3>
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
                  </span>
                  <span>
                    {percent(rateOf(countOf(tendency)))}, {sample(tendency, true)}
                  </span>
                  <span>{leagueCopy(tendency.league)}</span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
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
