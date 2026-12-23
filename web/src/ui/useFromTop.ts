import { useLayoutEffect, type RefObject } from 'react'

/**
 * The frame of a panel stays while its content changes, and would keep how far the one before was scrolled.
 * A new subject starts at its title. Depending on the screen, what moves is the frame or what is in it.
 */
export function useFromTop(frame: RefObject<HTMLElement | null>, subject: string) {
  useLayoutEffect(() => {
    const { current } = frame
    if (!current) return
    for (const one of [current, ...current.children]) one.scrollTop = 0
  }, [frame, subject])
}
