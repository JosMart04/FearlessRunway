import { useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import type { ReactNode } from 'react'
import './LightMark.css'

const FLARE = { opacity: [0, 1, 0], scale: [0.8, 1.5, 2.6] }
const OUT = [1, 0.15, 0.95, 0.1, 0.7, 0]

/** What a lamp does between two drawings. Turning on is the hand of the coach: the same burst, backwards. */
export type Change = 'goes-out' | 'comes-back' | 'turns-on' | 'fades'

/** Seconds that the longest of them takes, from its delay on. */
export const FLICKER = 0.58
/** The same for a lamp that goes out. */
export const GOES_OUT = 0.46

interface Props {
  was: ReactNode
  children: ReactNode
  change: Change
  /** Seconds to wait before changing. */
  delay?: number
}

/** A drawing that gives way to another, like a lamp. Without motion it only fades. */
export function Flicker({ was, children, change, delay = 0 }: Props) {
  const reduced = useReducedMotion()
  const now = reduced ? 'fades' : change
  const [goesOut, comesBack, turnsOn] = [now === 'goes-out', now === 'comes-back', now === 'turns-on']
  return (
    <span className="mark-change">
      {(goesOut || turnsOn) && (
        <m.span
          className="mark-change__flare"
          initial={{ opacity: 0, scale: turnsOn ? 2.6 : 0.8 }}
          animate={{ opacity: FLARE.opacity, scale: turnsOn ? FLARE.scale.toReversed() : FLARE.scale }}
          transition={{ duration: 0.4, delay, ease: turnsOn ? 'easeIn' : 'easeOut' }}
          aria-hidden="true"
        />
      )}
      <m.span
        initial={{ opacity: 1 }}
        animate={{ opacity: goesOut ? OUT : 0 }}
        transition={{
          duration: goesOut ? 0.38 : 0.16,
          delay: turnsOn ? delay + 0.2 : delay,
          ease: 'linear',
        }}
      >
        {was}
      </m.span>
      <m.span
        initial={{ opacity: 0 }}
        animate={{ opacity: turnsOn ? OUT.toReversed() : comesBack ? [0, 0.7, 0.2, 1] : 1 }}
        transition={{
          duration: turnsOn ? 0.38 : comesBack ? 0.3 : 0.16,
          delay: goesOut ? delay + 0.3 : turnsOn ? delay + 0.2 : delay,
          ease: 'linear',
        }}
      >
        {children}
      </m.span>
    </span>
  )
}
