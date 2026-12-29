import type { Answer, Cell } from '../../engine/one-role.ts'
import { Flicker, type Change } from '../../ui/Flicker.tsx'
import './CellMark.css'

/** What a champion is for the player of its column. */
export type Kind = 'lamp' | 'unlit' | Exclude<Answer, null>

interface Drawing {
  cell: Cell
  kind: Kind
  /** Who picks it or bans it, under the mark. */
  name: string | null
}

interface Props extends Drawing {
  /** How it was before the last action, while it changes. */
  was?: Drawing
  delay?: number
}

/** One champion in one game. Each state has its own shape, so that it can be read without color. */
export function CellMark({ was, delay = 0, ...now }: Props) {
  if (!was || isSame(was, now)) return <Drawn {...now} />
  return (
    <Flicker was={<Drawn {...was} />} change={changeOf(was, now)} delay={delay}>
      <Drawn {...now} />
    </Flicker>
  )
}

const isLit = ({ cell, kind }: Drawing) => kind !== 'unlit' && cell.counts
const isSame = (a: Drawing, b: Drawing) =>
  a.kind === b.kind && a.name === b.name && a.cell.kind === b.cell.kind && a.cell.counts === b.cell.counts

function changeOf(was: Drawing, now: Drawing): Change {
  if (was.kind === 'unlit' && now.kind !== 'unlit' && isLit(now)) return 'turns-on'
  // A pick is lit too, but it is the last time: its lamp gives way to the check like one that goes out.
  if (isLit(was) && (!isLit(now) || now.cell.kind === 'own')) return 'goes-out'
  return isLit(now) && !isLit(was) ? 'comes-back' : 'fades'
}

const DIAMOND = 'M12 3.6 20.4 12 12 20.4 3.6 12Z'

/** The lamp itself, by what the champion is: a circle of the record, or the diamond of the coach. */
function Lamp({ kind, r }: { kind: Kind; r: number }) {
  if (kind === 'unlit') return <circle className="cell__dash" cx="12" cy="12" r={r + 1} />
  if (kind === 'lamp') return <circle className="cell__lamp" cx="12" cy="12" r={r} />
  return (
    <g transform={`translate(12 12) scale(${r / 6.4}) translate(-12 -12)`}>
      <path className="cell__lamp" d={DIAMOND} />
      {kind === 'practice' && <path className="cell__core" d="M12 8.2 15.8 12 12 15.8 8.2 12Z" />}
    </g>
  )
}

function Drawn({ cell, kind, name }: Drawing) {
  const lit = isLit({ cell, kind, name })
  const side = cell.kind === 'taken' || cell.kind === 'banned' ? cell.side : null
  return (
    <span className={`cell cell--${cell.kind} ${lit ? 'cell--lit' : ''} ${side ? `cell--${side}` : ''}`}>
      <svg viewBox="0 0 24 24">
        {cell.kind === 'gone' && <circle className="cell__dot" cx="12" cy="12" r="1.8" />}
        {cell.kind === 'open' && <Lamp kind={kind} r={6.4} />}
        {cell.kind === 'own' &&
          (lit ? (
            <>
              {kind === 'lamp' ? <circle className="cell__lamp" cx="12" cy="12" r="10" /> : <path className="cell__lamp" d="M12-1.4 25.4 12 12 25.4-1.4 12Z" />}
              <path className="cell__check" d="m7.4 12.4 3.2 3.2 6.2-7" />
            </>
          ) : (
            <>
              <circle className="cell__line" cx="12" cy="12" r="9.4" />
              <path className="cell__check cell__check--hollow" d="m7.4 12.4 3.2 3.2 6.2-7" />
            </>
          ))}
        {cell.kind === 'taken' && (
          <>
            <rect className="cell__team" x="1.2" y="1.2" width="21.6" height="21.6" rx="3" />
            {(lit || kind === 'unlit') && <Lamp kind={kind} r={kind === 'unlit' ? 5 : 5.4} />}
          </>
        )}
        {cell.kind === 'banned' && (
          <>
            {lit ? <Lamp kind={kind} r={6.4} /> : <circle className={kind === 'unlit' ? 'cell__dash' : 'cell__off'} cx="12" cy="12" r="8" />}
            <path className={lit ? 'cell__cut cell__cut--lit' : 'cell__cut'} d={lit ? 'M4 20 20 4' : 'M6.4 17.6 17.6 6.4'} />
          </>
        )}
      </svg>
      {name && <small className="cell__name">{name}</small>}
    </span>
  )
}
