import type { LightState } from '../engine/runway.ts'
import './LightMark.css'

interface Props {
  state: LightState
  contested?: boolean
  /** Picked from outside the comfort pool: a check without a lamp. */
  outside?: boolean
}

/** The shape of a light. Every state has its own form, so color is never the only signal. */
export function LightMark({ state, contested = false, outside = false }: Props) {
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
