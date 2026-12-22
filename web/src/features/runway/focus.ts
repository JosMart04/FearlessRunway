import type { Role, Side } from '../../engine/types.ts'

/** What the side panel talks about. */
export type Focus =
  | { kind: 'champion'; championId: string; side: Side; role: Role }
  | { kind: 'runway'; side: Side; role: Role }

export const sameFocus = (a: Focus | null, b: Focus | null): boolean =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.kind === b.kind &&
    a.side === b.side &&
    a.role === b.role &&
    (a.kind !== 'champion' || b.kind !== 'champion' || a.championId === b.championId))
