import { useEffect, useRef } from 'react'
import type { Session } from './useSession.ts'

export interface Shortcuts {
  /** Each one is left out where the screen has nothing to do with it. */
  game?: (index: number) => void
  search?: () => void
  undo?: () => unknown
  redo?: () => unknown
  escape?: () => void
}

/** An empty search box does not hold the shortcuts back: no champion has a number or a slash. */
const isTyping = (target: EventTarget | null) =>
  (target instanceof HTMLInputElement && target.value !== '') ||
  target instanceof HTMLSelectElement ||
  target instanceof HTMLTextAreaElement

/** A dialog covers the plan: no key may change what is under it, and Escape belongs to the dialog. */
export const isCovered = () => document.querySelector('dialog[open]') !== null

/** The two steps of the plan by themselves, for the screens that only show it. */
export const useStepKeys = ({ history, dispatch }: Pick<Session, 'history' | 'dispatch'>) =>
  useShortcuts({
    undo: () => history.past.length > 0 && dispatch({ type: 'undo' }),
    redo: () => history.future.length > 0 && dispatch({ type: 'redo' }),
  })

/** 1 to 5 change game, / searches, Ctrl+Z undoes, Ctrl+Y or Ctrl+Shift+Z redoes. */
export function useShortcuts(current: Shortcuts) {
  const latest = useRef(current)
  useEffect(() => {
    latest.current = current
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isCovered()) return
      const shortcuts = latest.current
      if (event.key === 'Escape') return shortcuts.escape?.()
      if (isTyping(event.target)) return
      const key = event.key.toLowerCase()
      if (event.ctrlKey || event.metaKey) {
        if (key === 'z' || key === 'y') {
          event.preventDefault()
          if (key === 'y' || event.shiftKey) shortcuts.redo?.()
          else shortcuts.undo?.()
        }
        return
      }
      if (event.altKey) return
      if (key === '/' && shortcuts.search) {
        event.preventDefault()
        shortcuts.search()
      } else if (/^[1-5]$/.test(key) && shortcuts.game) {
        event.preventDefault()
        shortcuts.game(Number(key) - 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
