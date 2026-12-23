import { useLayoutEffect, useRef } from 'react'
import { isCovered } from '../runway/useShortcuts.ts'

interface Keys {
  toggle: () => void
  forward: () => void
  back: () => void
  game: (index: number) => void
  escape: () => void
}

const CONTROLS = 'button, a, summary'

/** Space plays and pauses, the arrows go turn by turn, and 1 to 5 change game. */
export function usePlaybackKeys(current: Keys) {
  const latest = useRef(current)
  useLayoutEffect(() => {
    latest.current = current
  })
  // As soon as the controls can be seen, their keys work.
  useLayoutEffect(() => {
    /** The control that a click left with the focus. The browser itself forgets it with the next key. */
    let clicked: Element | null = null
    const onPointerDown = ({ target }: PointerEvent) => {
      clicked = target instanceof Element ? target.closest(CONTROLS) : null
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (isCovered()) return
      const keys = latest.current
      const { target, key } = event
      // The lights of a runway have used the arrow already.
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      if (key === 'Escape') return keys.escape()
      if (key === ' ') {
        // On a control reached with the keyboard, Space presses it. After a click, it plays.
        const control = target instanceof Element ? target.closest(CONTROLS) : null
        if (control && control !== clicked) return
        if (control instanceof HTMLElement) control.blur()
        event.preventDefault()
        if (!event.repeat) keys.toggle()
      } else if (key === 'ArrowRight' || key === 'ArrowLeft') {
        event.preventDefault()
        if (key === 'ArrowRight') keys.forward()
        else keys.back()
      } else if (/^[1-5]$/.test(key)) {
        event.preventDefault()
        keys.game(Number(key) - 1)
      }
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])
}
