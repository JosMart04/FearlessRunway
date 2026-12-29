import { useSyncExternalStore } from 'react'

const subscribe = (onChange: () => void) => {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

/** The width that the page has to draw in, without the scroll bar. */
export const useWidth = (): number => useSyncExternalStore(subscribe, () => document.documentElement.clientWidth)
