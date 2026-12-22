import type { Role, Side } from '../../engine/types.ts'

/** What the side panel talks about. */
export type Focus =
  /** The note says why what another screen asked for cannot be done here. */
  | { kind: 'champion'; championId: string; side: Side; role: Role; note?: string }
  | { kind: 'runway'; side: Side; role: Role }
  /** Writing what the player can take. The alert of a runway without a record waits until it closes. */
  | { kind: 'pool'; side: Side; role: Role }

export const sameFocus = (a: Focus | null, b: Focus | null): boolean =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.kind === b.kind &&
    a.side === b.side &&
    a.role === b.role &&
    (a.kind !== 'champion' || b.kind !== 'champion' || a.championId === b.championId))
