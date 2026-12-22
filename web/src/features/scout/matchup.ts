import type { ActionKind, Lineups } from '../../engine/types.ts'
import { removedCopy } from '../runway/copy.ts'

/** What changing the opponent did to the series, said where it was changed. */
export function matchupCopy({ us, them }: Lineups, placed: Record<ActionKind, number>): string {
  const what = `Now ${us.name} against ${them.name}`
  return removedCopy(what, placed) ?? `${what}. The series was empty.`
}
