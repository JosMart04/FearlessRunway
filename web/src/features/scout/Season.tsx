import type { CSSProperties } from 'react'
import type { Counted } from '../../data/scout.ts'
import { seasonOf } from '../../engine/scout.ts'
import './Season.css'

interface Props {
  entry: Counted
  firstHalf: number
}

/**
 * The season as a row of lights: one per game that counts, oldest first, lit where it happened.
 * The space in the middle parts both halves. The numbers next to it say the same in words.
 */
export function Season({ entry, firstHalf }: Props) {
  const halves = seasonOf(entry, firstHalf)
  const longest = Math.max(...halves.map((games) => games.length))
  return (
    <span className="season" aria-hidden="true">
      {halves.map((games, half) => (
        <span key={half} className="season__half" style={{ '--games': games.length, '--share': games.length / longest } as CSSProperties}>
          {games.map((seen, index) => (
            <i key={index} className={seen ? 'season__lit' : undefined} />
          ))}
        </span>
      ))}
    </span>
  )
}
