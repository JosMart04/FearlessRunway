import { useContext } from 'react'
import { BlockedContext } from './blocked.ts'

/** Next to a ban that cannot be made any more: why, and in which game. Nothing when it can. */
export function BanBlocked({ championId, short = false }: { championId: string; short?: boolean }) {
  const said = useContext(BlockedContext)(championId, short)
  return said && <span className="blocked">{said}.</span>
}
