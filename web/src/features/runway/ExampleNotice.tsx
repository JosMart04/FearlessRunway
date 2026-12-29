import { useState } from 'react'
import { useMatch } from '../../ui/useMatch.ts'
import type { NoticeCopy } from './real-copy.ts'
import './ExampleNotice.css'

interface Props {
  notice: NoticeCopy
  /** Only the short words, with the rest one press away, whatever the screen. */
  isShort?: boolean
}

/**
 * What an example says of itself. The one with a real series has more to say than fits in a line, and on most windows
 * a second line would push our own runways under the draft: there the rest waits behind a button, which says so.
 */
export function ExampleNotice({ notice, isShort = false }: Props) {
  const { title, detail, short, more, isWaiting } = notice
  const isTall = useMatch('(width >= 1240px) and (height >= 960px)')
  const [isOpen, setOpen] = useState(false)
  const folds = short !== undefined && (isShort || !isTall)
  return (
    <p className={`notice notice--example ${isWaiting ? 'notice--waiting' : ''}`} role="status">
      <strong>{title}</strong> {folds && !isOpen ? short : detail} {(!folds || isOpen) && more}{' '}
      {folds && (
        <button type="button" className="link" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
          {isOpen ? 'Less' : 'More'}
        </button>
      )}
    </p>
  )
}
