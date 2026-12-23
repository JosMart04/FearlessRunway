import { ROLES, type Role, type Side } from '../../engine/types.ts'

/** What the side panel talks about. */
export type Focus =
  /**
   * The note says why what another screen asked for cannot be done here. Without a role, nothing in the
   * data says who would play it: the coach has to.
   */
  | { kind: 'champion'; championId: string; side: Side; role: Role | null; note?: string }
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

/**
 * Which side the panel opens at where it covers the runways: the one that what was pressed is not at.
 * The lane in the middle leaves room on the right.
 */
export const panelSide = (focus: Focus | null): string =>
  focus?.role && ROLES.indexOf(focus.role) > 2 ? 'panel--left' : ''
