import { useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import type { LightState } from '../engine/runway.ts'
import './LightMark.css'

interface Look {
  state: LightState
  contested?: boolean
  /** Picked from outside the comfort pool: a check without a lamp. */
  outside?: boolean
}

interface Props extends Look {
  /** How it looked before the last action. The light goes from one to the other. */
  was?: Look
  /** Seconds to wait before changing. */
  delay?: number
}

/** The shape of a light, and how it changes when a champion is played or comes back. */
export function LightMark({ was, delay = 0, ...now }: Props) {
  const reduced = useReducedMotion()
  if (!was) return <Mark {...now} />
  // A lamp flickers when it goes out and when it comes back. Without motion, it only fades.
  const goesOut = was.state.kind === 'available' && !reduced
  const comesBack = now.state.kind === 'available' && !reduced
  return (
    <span className="mark-change">
      {goesOut && (
        <m.span
          className="mark-change__flare"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: [0, 1, 0], scale: [0.8, 1.5, 2.6] }}
          transition={{ duration: 0.4, delay, ease: 'easeOut' }}
          aria-hidden="true"
        />
      )}
      <m.span
        initial={{ opacity: 1 }}
        animate={{ opacity: goesOut ? [1, 0.15, 0.95, 0.1, 0.7, 0] : 0 }}
        transition={{ duration: goesOut ? 0.38 : 0.16, delay, ease: 'linear' }}
      >
        <Mark {...was} />
      </m.span>
      <m.span
        initial={{ opacity: 0 }}
        animate={{ opacity: comesBack ? [0, 0.7, 0.2, 1] : 1 }}
        transition={{
          duration: comesBack ? 0.3 : 0.16,
          delay: goesOut ? delay + 0.3 : delay,
          ease: 'linear',
        }}
      >
        <Mark {...now} />
      </m.span>
    </span>
  )
}

/** Every state has its own form, so color is never the only signal. */
function Mark({ state, contested = false, outside = false }: Look) {
  const kind = state.kind === 'available' && contested ? 'contested' : state.kind
  return (
    <span className={`mark mark--${kind} ${outside ? 'mark--outside' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 20 20">
        {kind === 'available' && <circle className="mark__lamp" cx="10" cy="10" r="6" />}
        {kind === 'contested' && (
          <>
            <circle className="mark__lamp" cx="10" cy="10" r="4.4" />
            <circle className="mark__ring" cx="10" cy="10" r="8" />
          </>
        )}
        {kind === 'picked' && (
          <>
            <circle className="mark__disc" cx="10" cy="10" r="8.6" />
            <path className="mark__check" d="m5.9 10.4 2.9 2.9 5.4-6.2" />
          </>
        )}
        {state.kind === 'used' && (
          <>
            <circle className="mark__ring" cx="10" cy="10" r="8.6" />
            <text className="mark__game" x="10" y="14.7">
              {state.game + 1}
            </text>
          </>
        )}
        {kind === 'banned' && (
          <>
            <circle className="mark__ring" cx="10" cy="10" r="7.4" />
            <path className="mark__ring" d="M4.8 15.2 15.2 4.8" />
          </>
        )}
      </svg>
    </span>
  )
}
