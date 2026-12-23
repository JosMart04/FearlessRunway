import type { Ghost } from '../../data/ghost.ts'
import type { Candidate, GhostTurn } from '../../engine/ghost.ts'
import { starterOf } from '../../engine/runway.ts'
import type { Lineups } from '../../engine/types.ts'
import { ROLE_NAMES } from '../../ui/format.ts'
import { gamesCopy, measuredCopy, openCopy, playerCopy, rolesCopy, shareCopy, sourceCopy } from './copy.ts'
import './Ghost.css'

interface Props {
  ghost: Ghost | null
  failed: boolean
  turn: GhostTurn
  list: Candidate[]
  lineups: Lineups
  championName: (id: string) => string
  /** Opens a champion of the list, to see what it would cost before placing it. */
  onLook: (candidate: Candidate) => void
  /** Lets the rival take one of the list. */
  onDraw: () => void
  /** Chooses their next pick, when the draft waits for something else. */
  onNext: (slot: number) => void
  onRetry: () => void
  onClose: () => void
}

/** Five common champions for a pick of the rival, where they come from and how often they are right. */
export function GhostPanel(props: Props) {
  const { ghost, failed, turn, list, lineups, championName } = props
  const { onLook, onDraw, onNext, onRetry, onClose } = props
  const { them } = lineups
  const measured = ghost && measuredCopy(ghost)
  return (
    <section className="ghost-draft" aria-labelledby="ghost-title">
      <header className="card__head">
        <h2 id="ghost-title" tabIndex={-1}>
          Ghost Draft: <small>league picks</small>
        </h2>
        <button type="button" className="card__close" aria-label="Turn Ghost Draft off" onClick={onClose}>
          ×
        </button>
      </header>
      {failed ? (
        <p>
          The picks of the league could not be loaded.{' '}
          <button type="button" className="link" onClick={onRetry}>
            Try again
          </button>
        </p>
      ) : !ghost ? (
        <p role="status">Calling the ghost…</p>
      ) : (
        <>
          <p className="ghost-draft__source">{sourceCopy(ghost, them.name)}</p>
          {measured && (
            <p className="ghost-draft__rate">
              <strong>{measured.main}</strong> {measured.detail}
            </p>
          )}
          {turn.kind === 'pick' ? (
            <>
              <h3>
                Turn {turn.slot + 1}: {them.name} picks, with {openCopy(turn.open)} open
              </h3>
              <ol>
                {list.map((candidate) => (
                  <li key={candidate.championId}>
                    <p>
                      <button type="button" onClick={() => onLook(candidate)}>
                        {championName(candidate.championId)}
                      </button>{' '}
                      {candidate.roles.length > 1 && `${rolesCopy(candidate)}: `}
                      {candidate.roles.map(shareCopy).join(', ')}
                    </p>
                    {candidate.roles.map(({ role }) => (
                      <p key={role} className="ghost-draft__player">
                        {playerCopy(starterOf(lineups, 'them', role), candidate.championId, ghost.once)}
                      </p>
                    ))}
                  </li>
                ))}
              </ol>
              {list.length === 0 && <p>Nothing that pros picked in those roles is left.</p>}
              <button type="button" className="button button--main" disabled={list.length === 0} onClick={onDraw}>
                Let {them.name} take a common pick
              </button>
              <p className="ghost-draft__small">
                It takes one of these, the most picked ones more often, and Undo takes it back.
              </p>
            </>
          ) : (
            <>
              <p className="ghost-draft__wait">
                {turn.kind === 'complete'
                  ? 'This draft is complete.'
                  : turn.kind === 'ban'
                    ? `${them.name} bans now. There is no list for bans: only picks were measured.`
                    : `This turn is of ${lineups.us.name}. The list comes with a pick of ${them.name}.`}
              </p>
              {turn.next !== null && (
                <button type="button" className="button" onClick={() => onNext(turn.next!)}>
                  Go to their next pick, turn {turn.next + 1}
                </button>
              )}
            </>
          )}
          <p className="ghost-draft__small">{gamesCopy(ghost)}</p>
        </>
      )}
    </section>
  )
}

/** "Ryze for Saint", said after the rival has picked. */
export const drawnCopy = (team: string, champion: string, player: string | null, role: keyof typeof ROLE_NAMES) =>
  `${team} picks ${champion} for ${player ?? ROLE_NAMES[role]}. Undo takes it back.`
