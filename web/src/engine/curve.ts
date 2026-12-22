/** One stretch of the runway curve. `to` is null when it has no upper end. */
export interface CurveRange {
  from: number
  to: number | null
  picks: number
  comfort: number
}

/** How often players with that many comfort champions left picked one of them. */
export interface Chance {
  rate: number
  /** Picks behind the rate. */
  picks: number
}

export function chanceAt(curve: readonly CurveRange[], options: number): Chance | null {
  const range = curve.find(({ from, to }) => options >= from && (to === null || options <= to))
  return range && range.picks > 0
    ? { rate: range.comfort / range.picks, picks: range.picks }
    : null
}
