import { useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import type { CSSProperties } from 'react'
import type { LightState } from '../engine/runway.ts'
import './LightMark.css'

interface Look {
  state: LightState
  contested?: boolean
  /** Picked from outside the comfort pool: a check without a lamp. */
  outside?: boolean
  /** The diamond is always the hand of the coach. Added: the whole light is one. */
  added?: boolean
  /** Added to practice: the same diamond with a dark center, so nobody takes it for one that the player has. */
  practice?: boolean
  /** Marked: a small one next to the light. */
  marked?: boolean
  /** Taken out of the pool: a hollow one, for as long as the coach wants it out. */
  removed?: boolean
  /** Chance of being still there in a game to come: the lamp has as much light. Whole without one. */
  chance?: number
  /** Not lit yet. Only the moment before the coach turns it on. */
  dark?: boolean
}

interface Props extends Look {
  /** How it looked before the last action. The light goes from one to the other. */
  was?: Look
  /** Seconds to wait before changing. */
  delay?: number
}

const FLARE = { opacity: [0, 1, 0], scale: [0.8, 1.5, 2.6] }
const OUT = [1, 0.15, 0.95, 0.1, 0.7, 0]

/** The shape of a light, and how it changes when a champion is played or comes back. */
export function LightMark({ was, delay = 0, ...now }: Props) {
  const reduced = useReducedMotion()
  if (!was) return <Mark {...now} />
  const lit = ({ state, dark, removed }: Look) => state.kind === 'available' && !dark && !removed
  // A lamp flickers when it goes out and when it comes back. Without motion, it only fades.
  const goesOut = lit(was) && !lit(now) && !reduced
  const comesBack = lit(now) && !reduced
  // What the coach turns on is the same burst backwards: the ring closes in and the lamp stays lit.
  const turnsOn = comesBack && !lit(was) && (was.dark === true || was.removed === true)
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
        <Mark {...was} />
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
        <Mark {...now} />
      </m.span>
    </span>
  )
}

/** The outline of a light: a circle for the record, a diamond for what the coach added. */
function Outline({ className, reach, added }: { className: string; reach: number; added: boolean }) {
  return added ? (
    <path className={className} d={`M10 ${10 - reach}L${10 + reach} 10 10 ${10 + reach} ${10 - reach} 10Z`} />
  ) : (
    <circle className={className} cx="10" cy="10" r={reach} />
  )
}

/** Every state has its own form, so color is never the only signal. */
function Mark({ state, contested = false, outside = false, added = false, practice, marked, removed, dark, chance }: Look) {
  const kind = removed
    ? 'removed'
    : dark
      ? 'dark'
      : state.kind === 'available' && contested
        ? 'contested'
        : state.kind
  // A diamond needs to reach further than a circle to look the same size.
  const shape = (className: string, circle: number, diamond: number) => (
    <Outline className={className} reach={added ? diamond : circle} added={added} />
  )
  const isPart = chance !== undefined && (kind === 'available' || kind === 'contested')
  /** The lamp itself. With a chance, the style leaves only that much of it lit, inside its glass. */
  const lamp = (circle: number, diamond: number) => (
    <>
      {isPart && shape('mark__glass', circle, diamond)}
      {shape('mark__lamp', circle, diamond)}
    </>
  )
  return (
    <span
      className={`mark mark--${kind} ${outside ? 'mark--outside' : ''} ${added ? 'mark--added' : ''} ${isPart ? 'mark--part' : ''}`}
      style={isPart ? ({ '--chance': chance } as CSSProperties) : undefined}
      aria-hidden="true"
    >
      <svg viewBox="0 0 20 20">
        {kind === 'available' && lamp(6, 7.8)}
        {kind === 'available' && practice && <Outline className="mark__core" reach={3.6} added />}
        {kind === 'contested' && (
          <>
            {lamp(4.4, 5.4)}
            {shape('mark__ring', 8, 10)}
          </>
        )}
        {kind === 'dark' && shape('mark__ring', 6, 7.4)}
        {kind === 'removed' && (
          <>
            <Outline className="mark__ring" reach={8} added />
            <path className="mark__ring" d="M7 10h6" />
          </>
        )}
        {kind === 'picked' && (
          <>
            {shape('mark__disc', 8.6, 11.4)}
            <path className="mark__check" d="m5.9 10.4 2.9 2.9 5.4-6.2" />
          </>
        )}
        {kind === 'used' && state.kind === 'used' && (
          <>
            {shape('mark__ring', 8.6, 11.2)}
            <text className="mark__game" x="10" y="14.7">
              {state.game + 1}
            </text>
          </>
        )}
        {kind === 'banned' && (
          <>
            {shape('mark__ring', 7.4, 9.6)}
            <path className="mark__ring" d={added ? 'M5.2 14.8 14.8 5.2' : 'M4.8 15.2 15.2 4.8'} />
          </>
        )}
        {marked && !removed && <path className="mark__flag" d="M17-1.6 21.6 3 17 7.6 12.4 3Z" />}
      </svg>
    </span>
  )
}
