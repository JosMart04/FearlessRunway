import type { CSSProperties } from 'react'
import { number } from '../../ui/format.ts'
import type { Figures } from './figures.ts'

/** Side of the square of one light. The drawing grows with its place. */
const STEP = 10

const circle = (index: number, lines: number, radius: number) => {
  const x = (Math.floor(index / lines) + 0.5) * STEP
  const y = ((index % lines) + 0.5) * STEP
  return `M${x - radius} ${y}a${radius} ${radius} 0 1 0 ${2 * radius} 0a${radius} ${radius} 0 1 0 ${-2 * radius} 0`
}
const circles = (from: number, to: number, lines: number, radius: number) =>
  Array.from({ length: to - from }, (_, index) => circle(from + index, lines, radius)).join('')

/** Lights with their halo, from one to another. */
const Lights = ({ from, to, lines }: { from: number; to: number; lines: number }) => (
  <>
    <path className="field__halo" d={circles(from, to, lines, 4.9)} />
    <path className="field__halo" d={circles(from, to, lines, 3.9)} />
    <path className="field__lamp" d={circles(from, to, lines, 2.7)} />
  </>
)

interface Props {
  games: Figures['games']
  /** How many lights stand one over the other in each row. */
  lines: number
}

/**
 * A row for each game, with a light for each comfort pick that was left and its place dark once it is gone. The
 * line is where the rule would have put the end of the row the night before. Only the last one has its number
 * written, where it is furthest: the others are for whoever cannot see the line.
 */
export function LightField({ games, lines }: Props) {
  const all = games[0]!.left
  const width = Math.ceil(all / lines) * STEP
  const height = lines * STEP
  return (
    <ol className="field">
      {games.map(({ left, said }, game) => (
        <li key={game} className="field__row">
          <span className="field__game">Game {game + 1}</span>
          <span className="field__lights" aria-hidden="true">
            <svg viewBox={`0 0 ${width} ${height}`}>
              <path className="field__gone" d={circles(left, all, lines, 2.1)} />
              <Lights from={0} to={left} lines={lines} />
              {said !== null && <path className="field__mark" d={`M${(said / lines) * STEP} -4V${height + 4}`} />}
            </svg>
            {left < all && (
              // The ones that were lost, on top. Only while they go out, and never for who asks for less motion.
              <svg
                className="field__lost"
                viewBox={`0 0 ${width} ${height}`}
                style={{ '--turn': game - 1 } as CSSProperties}
              >
                <Lights from={left} to={all} lines={lines} />
              </svg>
            )}
          </span>
          <span className="field__left">
            <b>{number(left)}</b>
            <span className="visually-hidden"> left</span>
            {said !== null && (
              <small className={game < games.length - 1 ? 'visually-hidden' : undefined}>we said {number(said)}</small>
            )}
          </span>
        </li>
      ))}
    </ol>
  )
}
