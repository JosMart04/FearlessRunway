import type { Runway } from './runway.ts'

/**
 * What a runway would have in each game if its player spent one comfort pick in every game before it that
 * has no pick planned. It is a subtraction, not a forecast, and nothing else in the app counts with it:
 * no alert, no headline, no sheet.
 *
 * Null where it says nothing new: the role has picked, no game before is open, or nothing lights it.
 */
export function ifSpent(games: readonly Runway[]): (number | null)[] {
  return games.map(({ picked, lights, options }, game) => {
    const open = games.slice(0, game).filter((before) => before.picked === null).length
    if (picked !== null || open === 0 || lights.length === 0) return null
    return Math.max(0, options - open)
  })
}
