import { useMemo, useState } from 'react'
import type { Planner } from '../../data/planner.ts'
import type { Players } from '../../data/players.ts'
import { personOf, seatsNow } from '../../engine/crew.ts'
import type { Role } from '../../engine/types.ts'
import { Confirm } from '../../ui/Confirm.tsx'
import { ROLE_NAMES } from '../../ui/format.ts'
import { workCopy } from '../pool/copy.ts'
import type { Session } from '../runway/useSession.ts'
import { matchupOf } from './BackToOriginal.tsx'
import type { Incoming } from './incoming.ts'
import { saveFile } from './save-file.ts'
import { isOriginal, write } from './saved.ts'

interface Props {
  incoming: Incoming
  from: 'file' | 'link'
  /** Everybody it was checked with. */
  players: Players
  session: Session
  planner: Planner
  /** What this browser keeps, when the app may write over it. */
  saved?: string | null
  onClose: () => void
}

const spot = (seat: string) => {
  const cut = seat.lastIndexOf(':')
  return `${seat.slice(0, cut)} ${ROLE_NAMES[seat.slice(cut + 1) as Role]}`
}

/** Asks before the work of a file or of a link takes the place of this one, and says what each one has. */
export function OpenWork({ incoming: { work, doubles }, from, players, session, planner, saved = null, onClose }: Props) {
  const mine = session.history.present
  const isLink = from === 'link'
  const [file, setFile] = useState<string | null>(null)
  const nameOf = useMemo(() => {
    const names = new Map(players.players.map(({ id, name }) => [id, name]))
    for (const { name: team, starters } of planner.teams) {
      for (const starter of starters) names.set(personOf(team, starter), starter.player ?? 'the open spot')
    }
    return (person: string) => names.get(person)!
  }, [players, planner])

  const { plan } = work
  // What somebody else wrote is not "your notes".
  const has = workCopy(plan.crew, plan.series, matchupOf(plan, planner), plan, isLink ? '' : 'your ')
  const now = isOriginal(mine, planner)
    ? null
    : workCopy(mine.crew, mine.series, matchupOf(mine, planner), mine)
  const replaces = now !== null || (isLink && saved !== null)
  const settled = seatsNow(planner.teams, plan.crew.seats)

  return (
    <Confirm
      title={
        doubles.length > 0
          ? `Somebody is in two spots in this ${isLink ? 'plan' : 'file'}.`
          : isLink
            ? 'Open the shared plan?'
            : 'Open this file?'
      }
      action={
        doubles.length > 0
          ? 'Swap them and open it'
          : isLink
            ? 'Open the shared plan'
            : replaces
              ? 'Replace mine with it'
              : 'Open it'
      }
      cancel={isLink && replaces ? 'Keep mine' : 'Cancel'}
      startsOnCancel={isLink}
      onClose={onClose}
      onConfirm={() => {
        session.open(work, from)
        window.scrollTo(0, 0)
      }}
    >
      {doubles.map(({ person, spots }) => (
        <p key={person}>
          <strong>{nameOf(person)}</strong> is in {spots.map(spot).join(' and ')}. Nobody can be in two spots.
          If you go on:{' '}
          {spots.map((seat) => `${nameOf(settled.get(seat)!)} plays ${spot(seat)}`).join(', and ')}.
        </p>
      ))}
      <p>It has {has ?? 'nothing but the original data'}.</p>
      {now && (
        <p>
          <strong>It replaces what you have now: {now}.</strong>{' '}
          {isLink ? 'Undo brings it back only while this page stays open.' : 'Undo brings it back.'}
        </p>
      )}
      {replaces && !now && (
        <p>
          <strong>It replaces something saved in this browser that this app could not read.</strong> Undo does not
          bring that back.
        </p>
      )}
      {isLink && replaces && (
        <div className="confirm__first">
          <button
            type="button"
            className="button"
            // With nothing of it on the screen, at least the file has what the browser keeps, as it is.
            onClick={() => setFile(saveFile(now ? write({ plan: mine, game: session.game }, planner) : saved!))}
          >
            Save mine to a file first
          </button>
          <p role="status">{file && `Look for ${file} in your downloads.`}</p>
        </div>
      )}
    </Confirm>
  )
}
