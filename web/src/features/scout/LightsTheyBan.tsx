import type { Count, Scout, Tendency } from '../../data/scout.ts'
import { countOf, halvesOf, rateOf } from '../../engine/scout.ts'
import { otherSide } from '../../engine/types.ts'
import { percent } from '../../ui/format.ts'
import {
  changeCopy,
  holdersOf,
  lightsBannedCopy,
  oneOpponentCopy,
  type NameOf,
} from './copy.ts'
import type { BanToOpen } from './opening.ts'
import type { Subject } from './subject.ts'

interface Props {
  scout: Scout
  subject: Subject
  nameOf: NameOf
  Title: 'h3' | 'h4'
  onEvidence: (ban: Tendency) => void
  onOpen: (ban: BanToOpen) => void
}

/** Comfort picks of the reader that this team banned more than the league. */
export function LightsTheyBan({ scout, subject, nameOf, Title, onEvidence, onOpen }: Props) {
  const { side, team, reader } = subject
  if (team.games.length < scout.rule.games) return null
  const lights = team.bans.flatMap((ban) => {
    const [holder] = holdersOf(ban.subject, reader)
    return holder ? [{ ban, holder }] : []
  })
  const said = lightsBannedCopy(team, reader, scout, lights.length)
  // Nothing to show: one line, and what was looked for one click away.
  if (lights.length === 0) {
    const { games, times, points } = scout.rule
    return (
      <details className="roles lights">
        <summary>{said}</summary>
        <p>
          It looks at every champion that {team.name} could ban in {games} games or more, and banned{' '}
          {times} times or more and {points} points over the league. None of them is a comfort pick of{' '}
          {reader.name}.
        </p>
      </details>
    )
  }
  return (
    <section className="lights" aria-labelledby={`lights-${side}`}>
      <Title id={`lights-${side}`} className="lights__title">
        {side === 'them' ? 'Comfort picks they may ban' : 'Comfort picks of theirs we ban'}
      </Title>
      <p>{said}</p>
      <ul>
        {lights.map(({ ban, holder }) => {
          const [times, total] = countOf(ban)
          const [first, second] = halvesOf(ban, team.firstHalf)
          const [before, after] = ban.leagueHalves
          const rate = (count: Count) => `${percent(rateOf(count))} of ${count[1]}`
          const notes = [
            ban.change && `${changeCopy(ban.change)}: ${rate(first)}, then ${rate(second)}`,
            // The league has a season of its own: without it, a change could be everybody's.
            ban.change && `League: ${rate(before)}, then ${rate(after)}`,
            oneOpponentCopy(ban, team, scout),
          ].filter((note) => note !== null)
          return (
            <li key={ban.subject} className="stretched">
              <span className="lights__who">
                <strong>{nameOf(ban.subject)}</strong> {holder.player}
                {holder.games === null && ' (your list)'}
              </span>
              <span>
                {percent(rateOf([times, total]))},{' '}
                <button
                  type="button"
                  className="proof"
                  aria-label={`${times}, see these games`}
                  onClick={() => onEvidence(ban)}
                >
                  {times}
                </button>{' '}
                of {total}
              </span>
              <span>
                League {percent(rateOf(ban.league))} of {ban.league[1]}
              </span>
              <button
                type="button"
                className="link lights__open"
                aria-label={`Open ${nameOf(ban.subject)} in Runway`}
                onClick={() =>
                  onOpen({
                    ban: side,
                    championId: ban.subject,
                    side: otherSide(side),
                    role: holder.role,
                  })
                }
              >
                Open
              </button>
              {notes.length > 0 && <small>{notes.join('. ')}</small>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
