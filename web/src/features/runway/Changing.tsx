import * as m from 'motion/react-m'
import './Changing.css'

interface Props {
  value: number
  /** The value before the last action, when it was another one. */
  was: number | undefined
  delay: number
}

/** A number that gives way to another as the wave of an action passes over it. */
export function Changing({ value, was, delay }: Props) {
  if (was === undefined || was === value) return value
  return (
    <span className="changing">
      <m.span
        className="changing__flash"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0.85, 0] }}
        transition={{ duration: 0.4, delay }}
        aria-hidden="true"
      />
      <m.span
        initial={{ opacity: 1 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 0.12, delay }}
        aria-hidden="true"
      >
        {was}
      </m.span>
      <m.span
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2, delay: delay + 0.12 }}
      >
        {value}
      </m.span>
    </span>
  )
}
