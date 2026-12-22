import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react'
import { GLOSSARY, type Part, type TermId } from './glossary.ts'
import './Term.css'

const WIDTH = 280
const EDGE = 12
/** Enough for the longest explanation. Closer to the bottom, it opens upwards. */
const HEIGHT = 150

/** A word that explains itself: under the pointer, with the keyboard or with a tap. */
export function Term({ id, children }: { id: TermId; children: string }) {
  const [place, setPlace] = useState<CSSProperties | null>(null)
  const tip = useId()
  const word = useRef<HTMLButtonElement>(null)
  const shown = place !== null

  const open = useCallback(() => {
    if (!word.current) return
    const box = word.current.getBoundingClientRect()
    const left = Math.max(EDGE, Math.min(box.left, document.documentElement.clientWidth - WIDTH - EDGE))
    setPlace(
      box.bottom + HEIGHT > window.innerHeight
        ? { left, bottom: window.innerHeight - box.top + 4 }
        : { left, top: box.bottom + 4 },
    )
  }, [])

  // Focusing a word can scroll the page: the explanation goes with it.
  useEffect(() => {
    if (!shown) return
    window.addEventListener('scroll', open, true)
    return () => window.removeEventListener('scroll', open, true)
  }, [shown, open])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !place) return
    event.preventDefault()
    event.stopPropagation()
    setPlace(null)
  }

  return (
    <span className="term" onMouseLeave={() => setPlace(null)}>
      <button
        ref={word}
        type="button"
        className="term__word"
        aria-describedby={place ? tip : undefined}
        onMouseEnter={open}
        onFocus={open}
        onClick={open}
        onBlur={() => setPlace(null)}
        onKeyDown={onKeyDown}
      >
        {children}
      </button>
      {place && (
        <span id={tip} role="tooltip" className="term__tip" style={{ ...place, width: WIDTH }}>
          {GLOSSARY[id]}
        </span>
      )}
    </span>
  )
}

export function Copy({ parts }: { parts: Part[] }) {
  return parts.map((part, index) =>
    typeof part === 'string' ? (
      part
    ) : (
      <Term key={index} id={part.term}>
        {part.text}
      </Term>
    ),
  )
}
