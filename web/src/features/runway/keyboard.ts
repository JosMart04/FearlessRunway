import { useLayoutEffect, type RefObject } from 'react'
import type { Role, Side } from '../../engine/types.ts'

/** Closing this panel would take the keyboard with it, or nothing has the keyboard. */
export const isLeaving = (panel: HTMLElement | null): boolean =>
  document.activeElement === null ||
  document.activeElement === document.body ||
  (panel?.contains(document.activeElement) ?? false)

/** Where the keyboard goes when a panel closes: the name of the player that it was about. */
export const laneButton = (side: Side, role: Role): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-lane="${side}-${role}"] button`)

/** The keyboard is in this panel, and it is what somebody is using: a click leaves the focus there too. */
export const isInUse = (panel: HTMLElement | null): boolean =>
  (panel?.contains(document.activeElement) ?? false) && document.activeElement!.matches(':focus-visible')

/**
 * While the mouse makes the panel show something that was not chosen, `goBack` returns to what was. It
 * does when the keyboard goes in, and with a key that would press a button of what is only being shown:
 * that key does nothing else.
 *
 * It listens before the panel is painted. After it, a key pressed at once found the button of the wrong champion
 * and nobody listening: up to 30 ms in WebKit.
 */
export function useChoice(panel: RefObject<HTMLElement | null>, goBack: (() => void) | null) {
  useLayoutEffect(() => {
    const box = panel.current
    if (!box || !goBack) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      // Space presses a button when it goes up.
      window.addEventListener('keyup', (up) => up.preventDefault(), { capture: true, once: true })
      goBack()
    }
    box.addEventListener('focusin', goBack)
    box.addEventListener('keydown', onKeyDown)
    return () => {
      box.removeEventListener('focusin', goBack)
      box.removeEventListener('keydown', onKeyDown)
    }
  })
}
