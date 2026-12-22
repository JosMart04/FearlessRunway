import { useSyncExternalStore } from 'react'

export const SCREENS = { runway: 'Runway', scout: 'Scout' } as const
export type Screen = keyof typeof SCREENS

const read = (): Screen => (window.location.hash === '#scout' ? 'scout' : 'runway')

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** The address decides the screen, so Back works and a link can open Scout. */
export const useScreen = (): Screen => useSyncExternalStore(subscribe, read)

export const openScreen = (screen: Screen) => {
  window.location.hash = screen
}
