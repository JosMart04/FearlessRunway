import { useEffect, useRef } from 'react'

export interface Shortcuts {
  game: (index: number) => void
  search: () => void
  undo: () => unknown
  redo: () => unknown
  escape: () => void
}

/** An empty search box does not hold the shortcuts back: no champion has a number or a slash. */
const isTyping = (target: EventTarget | null) =>
  (target instanceof HTMLInputElement && target.value !== '') || target instanceof HTMLSelectElement

/** A dialog covers the plan: no key may change what is under it, and Escape belongs to the dialog. */
const isCovered = () => document.querySelector('dialog[open]') !== null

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
      if (event.key === 'Escape') return shortcuts.escape()
      if (isTyping(event.target)) return
      const key = event.key.toLowerCase()
      if (event.ctrlKey || event.metaKey) {
        if (key === 'z' || key === 'y') {
          event.preventDefault()
          if (key === 'y' || event.shiftKey) shortcuts.redo()
          else shortcuts.undo()
        }
        return
      }
      if (event.altKey) return
      if (key === '/') {
        event.preventDefault()
        shortcuts.search()
      } else if (/^[1-5]$/.test(key)) {
        event.preventDefault()
        shortcuts.game(Number(key) - 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
