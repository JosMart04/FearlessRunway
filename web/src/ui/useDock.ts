import { useLayoutEffect, type RefObject } from 'react'

/**
 * Tells the page how much of its bottom an element covers while it stays there, as `--dock`. The page
 * then scrolls whatever gets the focus over it.
 *
 * At the end of the page it goes up with what is under it, and covers more of the screen: `--docked` is
 * where it is now, from the bottom. The panel of a small screen stands on it, and never goes behind it.
 */
export function useDock(element: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const dock = element.current!
    const root = document.documentElement
    const measure = () => {
      const stays = getComputedStyle(dock).position === 'sticky'
      root.style.setProperty('--dock', stays ? `${dock.offsetHeight}px` : '0px')
      const top = stays ? Math.max(0, root.clientHeight - dock.getBoundingClientRect().top) : 0
      root.style.setProperty('--docked', `${top}px`)
    }
    // It also hears a change of the width, which is what takes it out of the bottom.
    const observer = new ResizeObserver(measure)
    observer.observe(dock)
    // The height of the page changes where it is too, and so does the one of the window.
    observer.observe(document.body)
    addEventListener('scroll', measure, { passive: true })
    addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      removeEventListener('scroll', measure)
      removeEventListener('resize', measure)
      root.style.removeProperty('--dock')
      root.style.removeProperty('--docked')
    }
  }, [element])
}
