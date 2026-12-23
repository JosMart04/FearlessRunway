import { useSyncExternalStore } from 'react'
import { addressOf, screenOf, type Screen } from './screens.ts'

export { addressOf, SCREENS, titleOf, type Screen } from './screens.ts'

const read = (): Screen => screenOf(window.location.hash)

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** The address decides the screen, so Back works and a link can open any of them. */
export const useScreen = (): Screen => useSyncExternalStore(subscribe, read)

export const openScreen = (screen: Screen) => {
  window.location.hash = addressOf(screen)
}
