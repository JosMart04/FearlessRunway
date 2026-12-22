import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import './Sideways.css'

/** How much of the width a press moves: what was at the edge stays in view. */
const STEP = 0.6

/**
 * A place for a table that may be wider than the screen. While it is, a button over it says that there
 * is more, and the edge fades. It can be moved with a finger, with the wheel or with that button.
 */
export function Sideways({ className = '', children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState({ left: false, right: false })
  const look = useCallback(() => {
    const { scrollLeft, scrollWidth, clientWidth } = box.current!
    // Zoomed pages leave fractions of a pixel at the end.
    const next = { left: scrollLeft > 1, right: scrollLeft + clientWidth < scrollWidth - 1 }
    setMore((now) => (now.left === next.left && now.right === next.right ? now : next))
  }, [])
  useEffect(() => {
    const sizes = new ResizeObserver(look)
    sizes.observe(box.current!)
    sizes.observe(box.current!.firstElementChild!)
    return () => sizes.disconnect()
  }, [look])
  const move = () => {
    const { clientWidth, scrollLeft, scrollWidth } = box.current!
    const end = scrollWidth - clientWidth
    const next = scrollLeft + clientWidth * STEP
    // A last bit is not worth another press.
    const right = end - next < clientWidth * 0.2 ? end : next
    box.current!.scrollTo({ left: more.right ? right : 0 })
  }
  return (
    <div className={`sideways ${more.right ? 'sideways--more' : ''}`}>
      {(more.left || more.right) && (
        <button type="button" className="sideways__hint" onClick={move}>
          {more.right ? 'More columns to the right →' : '← Back to the first columns'}
        </button>
      )}
      <div ref={box} className={`sideways__box ${className}`} onScroll={look}>
        {children}
      </div>
    </div>
  )
}
