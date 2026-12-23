import { useState, type ReactNode } from 'react'
import { slugOf } from '../engine/champions.ts'
import './ChampionArt.css'

/** Off unless the app is built with VITE_CHAMPION_ART=on, after `scripts/copy-art.mjs` has copied the pictures. */
const IS_ON = import.meta.env.VITE_CHAMPION_ART === 'on'

interface Props {
  name: string
  /** Side of the square, in pixels. */
  size: number
  /** A mark that goes over its corner: a light stays a light, and a warning a warning. */
  mark?: ReactNode
  /** What goes in its place with the art off, or when the picture does not come. */
  children?: ReactNode
}

/** The picture of a champion. Its name is always next to it, so a screen reader hears nothing of this. */
export function ChampionArt({ name, size, mark, children = null }: Props) {
  const [failed, setFailed] = useState<string | null>(null)
  if (!IS_ON || failed === name) return children
  const picture = (
    <img
      key={name}
      className="art"
      src={`${import.meta.env.BASE_URL}champions/${slugOf(name)}.webp`}
      alt=""
      width={size}
      height={size}
      // Where a narrow screen hides it, it is never asked for.
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(name)}
    />
  )
  if (!mark) return picture
  return (
    <span className="art-marked">
      {picture}
      {mark}
    </span>
  )
}
