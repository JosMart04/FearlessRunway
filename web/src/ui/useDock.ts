import { useLayoutEffect, type RefObject } from 'react'

/**
 * Tells the page how much of its bottom an element covers while it stays there, as `--dock`. The page
 * then scrolls whatever gets the focus over it, and the panel of a small screen opens on top of it.
 */
export function useDock(element: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const dock = element.current!
    const root = document.documentElement
    const measure = () => {
      const stays = getComputedStyle(dock).position === 'sticky'
      root.style.setProperty('--dock', stays ? `${dock.offsetHeight}px` : '0px')
    }
    // It also hears a change of the width, which is what takes it out of the bottom.
    const observer = new ResizeObserver(measure)
    observer.observe(dock)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--dock')
    }
  }, [element])
}
