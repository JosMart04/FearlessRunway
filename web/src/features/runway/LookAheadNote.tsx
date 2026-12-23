import type { Planner } from '../../data/planner.ts'
import { shortCopy } from './look-ahead-copy.ts'
import './LookAheadNote.css'

/** Three lines on how Look ahead counts: with which games, how, and how far it was. Help has the rest. */
export function LookAheadNote({ planner }: { planner: Planner }) {
  const lines = shortCopy(planner)
  return (
    lines.length > 0 && (
      <ul className="ahead-note" aria-label="How Look ahead counts">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    )
  )
}
