import { otherSide } from '../../engine/types.ts'
import { holderCopy, holdersOf } from './copy.ts'
import { BanBlocked } from './BanBlocked.tsx'
import type { BanToOpen } from './opening.ts'
import type { Subject } from './subject.ts'

interface Props {
  championId: string
  subject: Subject
  onOpen: (ban: BanToOpen) => void
}

/** From a ban of one team to a light of the other. Nothing when nobody there is comfortable on it. */
export function RunwayLink({ championId, subject: { side, reader }, onOpen }: Props) {
  const holders = holdersOf(championId, reader)
  const main = holders[0]
  if (!main) return null
  return (
    <p className={`runway-link runway-link--${otherSide(side)}`}>
      <span>{holderCopy(holders)}</span>
      <button
        type="button"
        className="button button--small"
        onClick={() => onOpen({ ban: side, championId, side: otherSide(side), role: main.role })}
      >
        Open in Runway
      </button>
      <BanBlocked championId={championId} />
    </p>
  )
}
