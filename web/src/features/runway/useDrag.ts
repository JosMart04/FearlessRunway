import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Role, Side } from '../../engine/types.ts'

export interface Dragged {
  championId: string
  side: Side
  role: Role
}

interface Drag extends Dragged {
  x: number
  y: number
  /** Turn of the draft under the pointer. */
  over: number | null
}

const THRESHOLD = 6

const slotAt = (x: number, y: number): number | null => {
  const turn = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-slot]')
  return turn ? Number(turn.dataset.slot) : null
}

/**
 * Drags a light onto a turn of the draft with a mouse or a pen. Touch screens tap instead, so
 * that a finger can still scroll the page.
 */
export function useDrag(onDrop: (dragged: Dragged, slot: number) => void) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const cancel = useRef<(() => void) | null>(null)
  const drop = useRef(onDrop)
  useEffect(() => {
    drop.current = onDrop
  }, [onDrop])
  useEffect(() => () => cancel.current?.(), [])

  const start = useCallback((event: PointerEvent, dragged: Dragged) => {
    if (event.pointerType === 'touch' || event.button !== 0) return
    const { clientX, clientY } = event
    let moving = false

    const move = (next: globalThis.PointerEvent) => {
      const { clientX: x, clientY: y } = next
      if (!moving && Math.hypot(x - clientX, y - clientY) < THRESHOLD) return
      moving = true
      setDrag({ ...dragged, x, y, over: slotAt(x, y) })
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', stop)
      window.removeEventListener('keydown', escape)
      cancel.current = null
      setDrag(null)
    }
    const end = (last: globalThis.PointerEvent) => {
      const slot = moving ? slotAt(last.clientX, last.clientY) : null
      if (moving) {
        // The browser still sends a click to the light where the drag began.
        const swallow = (click: MouseEvent) => click.stopPropagation()
        window.addEventListener('click', swallow, { capture: true, once: true })
        setTimeout(() => window.removeEventListener('click', swallow, { capture: true }))
      }
      stop()
      if (slot !== null) drop.current(dragged, slot)
    }
    const escape = (key: KeyboardEvent) => key.key === 'Escape' && stop()

    cancel.current?.()
    cancel.current = stop
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('keydown', escape)
  }, [])

  return { drag, start }
}
