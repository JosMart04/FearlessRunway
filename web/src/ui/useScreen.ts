import { useSyncExternalStore } from 'react'

export const SCREENS = { runway: 'Runway', scout: 'Scout', crew: 'Crew', replay: 'Replay' } as const
/** The sheet of the staff is not in the menu: it opens from the plan it prints. */
export type Screen = keyof typeof SCREENS | 'flight-plan'

export const titleOf = (screen: Screen) => (screen === 'flight-plan' ? 'Flight Plan' : SCREENS[screen])

const read = (): Screen => {
  const name = window.location.hash.slice(1)
  // A part of Scout with an address of its own.
  if (name === 'first-selection') return 'scout'
  if (name === 'flight-plan') return name
  return Object.hasOwn(SCREENS, name) ? (name as Screen) : 'runway'
}

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** The address decides the screen, so Back works and a link can open any of them. */
export const useScreen = (): Screen => useSyncExternalStore(subscribe, read)

export const openScreen = (screen: Screen) => {
  window.location.hash = screen
}
