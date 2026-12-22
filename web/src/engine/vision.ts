import type { Vision, WardGrids } from '../data/vision.ts'

export const SIZE = 10
const BANDS = 3

export type SideFilter = 'both' | 'blue' | 'red'
const SIDE_FILTERS: SideFilter[] = ['both', 'blue', 'red']

/** `band` is null for the whole game. */
export interface WardFilter {
  side: SideFilter
  band: number | null
}

export interface WardMap {
  games: number
  wards: number
  /** Wards per square, from the own base to the enemy one, row by row from the bottom. */
  squares: number[]
}

/** The grids that a filter asks for, added up. */
export function mapOf({ games, squares }: WardGrids, { side, band }: WardFilter): WardMap {
  const sides = side === 'both' ? [0, 1] : [side === 'blue' ? 0 : 1]
  const bands = band === null ? [0, 1, 2] : [band]
  const chosen = sides.flatMap((one) => bands.map((part) => squares[one * BANDS + part]!))
  const total = chosen[0]!.map((_, square) => chosen.reduce((sum, grid) => sum + grid[square]!, 0))
  return {
    games: sides.reduce((sum, one) => sum + games[one]!, 0),
    wards: total.reduce((sum, count) => sum + count, 0),
    squares: total,
  }
}

export interface WardView {
  own: WardMap
  league: WardMap
  /** Squares clearly over and under the league. The rest are not told apart from it. */
  more: number[]
  fewer: number[]
}

/** What a team, or one of its players, does next to the league. Null without wards on record. */
export function viewOf(
  { teams, roles }: Vision,
  team: number,
  player: number | null,
  filter: WardFilter,
): WardView | null {
  const chosen = player === null ? teams[team]!.team : teams[team]!.players[player]
  if (!chosen) return null
  const own = mapOf(chosen, filter)
  const league =
    'league' in chosen
      ? mapOf(chosen.league, filter)
      : without(mapOf(roles.find(({ role }) => role === chosen.role)!, filter), own)
  const list = SIDE_FILTERS.indexOf(filter.side) * (BANDS + 1) + (filter.band === null ? 0 : filter.band + 1)
  return { own, league, more: chosen.more[list]!, fewer: chosen.fewer[list]! }
}

const without = (all: WardMap, own: WardMap): WardMap => ({
  games: all.games - own.games,
  wards: all.wards - own.wards,
  squares: all.squares.map((count, square) => count - own.squares[square]!),
})

/** A place of the map with the squares it is made of. */
export interface Place {
  name: string
  squares: number[]
}

const total = ({ squares }: WardMap, chosen: number[]) =>
  chosen.reduce((sum, square) => sum + squares[square]!, 0)

/** Wards per game in several squares together. */
export const perGame = (map: WardMap, squares: number[]): number =>
  map.games === 0 ? 0 : total(map, squares) / map.games

/** The whole map by places, from the own base to the enemy one. */
export const PLACES: readonly Place[] = allPlaces()

function allPlaces(): Place[] {
  const places = new Map<string, number[]>()
  for (let square = 0; square < SIZE * SIZE; square++) {
    const name = placeOf(square)
    places.set(name, [...(places.get(name) ?? []), square])
  }
  return [...places].map(([name, squares]) => ({ name, squares }))
}

/** The places with most wards, without those that have none. */
export const busiest = (map: WardMap, count: number): Place[] =>
  PLACES.filter(({ squares }) => total(map, squares) > 0)
    .toSorted((a, b) => total(map, b.squares) - total(map, a.squares))
    .slice(0, count)

/** What a coach would call a square. Coarse on purpose: the squares are. */
export function placeOf(square: number): string {
  const [column, row] = [square % SIZE, Math.floor(square / SIZE)]
  const depth = column + row
  const half = depth < SIZE - 2 ? 'own' : 'enemy'
  const middle = Math.abs(column - row) <= 1
  const part = column > row ? 'bottom' : 'top'
  if (square === 0) return 'own base'
  if (square === SIZE * SIZE - 1) return 'enemy base'
  if (depth >= SIZE - 2 && depth <= SIZE) {
    return middle ? 'river at mid lane' : `river, ${part === 'bottom' ? 'dragon' : 'Baron'} side`
  }
  const inLane = half === 'own' ? Math.min(column, row) <= 1 : Math.max(column, row) >= SIZE - 2
  if (middle) return `mid lane, ${half} half`
  return inLane ? `${part} lane, ${half} half` : `${half} jungle, ${part} side`
}
