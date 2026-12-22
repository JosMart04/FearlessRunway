import type { Lineups } from '../../engine/types.ts'
import type { Focus } from '../runway/focus.ts'
import { holderCopy, holdersOf } from './copy.ts'

interface Props {
  championId: string
  lineups: Lineups
  onOpen: (focus: Focus) => void
}

/** From a ban of theirs to a light of ours. Nothing when nobody of ours is comfortable on it. */
export function RunwayLink({ championId, lineups, onOpen }: Props) {
  const holders = holdersOf(championId, lineups.us)
  const main = holders[0]
  if (!main) return null
  return (
    <p className="runway-link">
      <span>{holderCopy(holders)}</span>
      <button
        type="button"
        className="button button--small"
        onClick={() => onOpen({ kind: 'champion', championId, side: 'us', role: main.role })}
      >
        Open in Runway
      </button>
    </p>
  )
}
