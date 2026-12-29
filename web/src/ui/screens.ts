import { ROLES, type Role } from '../engine/types.ts'

export const SCREENS = { runway: 'Runway', scout: 'Scout', crew: 'Lineups', replay: 'Replay' } as const
/** The sheet of the staff is not in the menu: it opens from the plan it prints. */
export type Screen = keyof typeof SCREENS | 'flight-plan'

export const titleOf = (screen: Screen) => (screen === 'flight-plan' ? 'Staff sheet' : SCREENS[screen])

/** What the address says of each screen. Inside, two of them keep the names they had at first. */
const ADDRESSES: Record<Screen, string> = {
  runway: 'runway',
  scout: 'scout',
  crew: 'lineups',
  replay: 'replay',
  'flight-plan': 'staff-sheet',
}

export const addressOf = (screen: Screen) => `#${ADDRESSES[screen]}`

/** One role of ours, game by game, is a place inside Runway: Back leaves it, and a link can open it. */
export const addressOfRole = (role: Role) => `${addressOf('runway')}/${role}`
export const roleIn = (hash: string): Role | null => ROLES.find((role) => addressOfRole(role) === hash) ?? null

/** The screen of an address. The ones of before the new names still open. */
export function screenOf(hash: string): Screen {
  if (roleIn(hash)) return 'runway'
  const name = hash.replace(/^#/, '')
  // A part of Scout with an address of its own.
  if (name === 'first-selection') return 'scout'
  const screens = Object.keys(ADDRESSES) as Screen[]
  return screens.find((screen) => ADDRESSES[screen] === name || screen === name) ?? 'runway'
}
