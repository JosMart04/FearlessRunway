import { useSyncExternalStore } from 'react'
import type { Role } from '../engine/types.ts'
import { addressOf, addressOfRole, roleIn, screenOf, type Screen } from './screens.ts'

export { addressOf, SCREENS, titleOf, type Screen } from './screens.ts'

const read = (): Screen => screenOf(window.location.hash)

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** The address decides the screen, so Back works and a link can open any of them. */
export const useScreen = (): Screen => useSyncExternalStore(subscribe, read)

const readRole = () => roleIn(window.location.hash)
/** The role that Runway shows game by game. Null for the ten runways. */
export const useRoleAddress = (): Role | null => useSyncExternalStore(subscribe, readRole)
/** From one role to another there is no new step to go back through: Back always leaves the view. */
export const showRole = (role: Role, isSwitch: boolean) => {
  if (isSwitch) window.location.replace(addressOfRole(role))
  else window.location.hash = addressOfRole(role)
}
export const leaveRole = () => window.location.replace(addressOf('runway'))

export const openScreen = (screen: Screen) => {
  window.location.hash = addressOf(screen)
}
