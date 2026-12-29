import { useEffect, useRef } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Planner } from '../../data/planner.ts'
import { SIDES, type Lineups, type Role, type Starter } from '../../engine/types.ts'
import { starterOf } from '../../engine/runway.ts'
import { ROLE_NAMES } from '../../ui/format.ts'
import { Games } from './Evidence.tsx'
import { noneCopy, ownCopy, ownOf } from './practice-copy.ts'
import { useOwnGames } from './useOwnGames.ts'
import './TheirGames.css'

interface Props {
  championId: string
  name: string
  role: Role
  lineups: Lineups
  planner: Planner
  loadOwnGames: Dataset['loadOwnGames']
  onClose: () => void
}

/**
 * Every game that this data has of both players of a role on a champion, with its day. It opens over the drawing,
 * which stays as it was under it.
 */
export function TheirGames({ championId, name, role, lineups, planner, loadOwnGames, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    if (!element.open) element.showModal()
  }, [])
  return (
    <dialog ref={dialog} className="confirm their-games" aria-labelledby="their-games-title" onClose={onClose}>
      <h2 id="their-games-title">{name}</h2>
      {SIDES.map((side) => (
        <Of key={side} starter={starterOf(lineups, side, role)} {...{ championId, planner, loadOwnGames }} />
      ))}
      <div className="confirm__actions">
        <button type="button" className="button" onClick={() => dialog.current!.close()}>
          Close
        </button>
      </div>
    </dialog>
  )
}

interface OfProps extends Pick<Props, 'championId' | 'planner' | 'loadOwnGames'> {
  starter: Starter
}

function Of({ starter, championId, planner, loadOwnGames }: OfProps) {
  const { own, retry } = useOwnGames(loadOwnGames, starter.playerId)
  // An open spot has nobody to have played anything.
  if (starter.player === null || starter.playerId === null) return null
  if (own.kind === 'loading') return <p>Reading the games of {starter.player}…</p>
  if (own.kind === 'failed') {
    return (
      <p role="alert">
        The games of {starter.player} could not be loaded.{' '}
        <button type="button" className="link" onClick={retry}>
          Try again
        </button>
      </p>
    )
  }
  const found = ownOf(own, championId, planner)
  const text = ownCopy(found, starter, planner)
  return (
    <section aria-label={`${starter.player}, ${ROLE_NAMES[starter.role]}`}>
      <h3>{text ?? noneCopy(starter, own.isWhole)}</h3>
      {text && <Games games={[...found.year, ...found.before]} />}
    </section>
  )
}
