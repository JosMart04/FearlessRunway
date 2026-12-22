import { describe, expect, it } from 'vitest'
import { exampleVision } from '../data/example-vision.ts'
import { isVision, type Vision, type WardGrids } from '../data/vision.ts'
import { busiest, mapOf, perGame, placeOf, PLACES, viewOf } from './vision.ts'

/** Six grids with a single ward each, in squares 1 to 6. */
const grids: WardGrids = {
  games: [2, 4],
  wards: 6,
  atBase: 0,
  squares: [1, 2, 3, 4, 5, 6].map((at) => Array.from({ length: 100 }, (_, square) => Number(square === at))),
}
const lit = (squares: number[]) => squares.flatMap((count, square) => (count > 0 ? [square] : []))

describe('the filters of the map', () => {
  it.each([
    [{ side: 'both', band: null }, [1, 2, 3, 4, 5, 6], 6],
    [{ side: 'blue', band: null }, [1, 2, 3], 2],
    [{ side: 'red', band: 0 }, [4], 4],
    [{ side: 'both', band: 2 }, [3, 6], 6],
  ] as const)('%o', (filter, squares, games) => {
    const map = mapOf(grids, filter)
    expect(lit(map.squares)).toEqual(squares)
    expect([map.wards, map.games]).toEqual([squares.length, games])
  })

  it('counts per game, and nothing without games', () => {
    expect(perGame(mapOf(grids, { side: 'both', band: null }), [1, 2, 3])).toBe(0.5)
    expect(perGame({ games: 0, wards: 0, squares: [0] }, [0])).toBe(0)
  })
})

describe('next to the league', () => {
  const vision: Vision = {
    schema: 1,
    bands: [[0, 10], [10, 20], [20, null]],
    minimumWards: 10,
    roles: [{ role: 'top', ...grids, games: [10, 10] }],
    teams: [
      {
        name: 'Harbor',
        team: null,
        players: [
          { role: 'top', ...grids, more: Array.from({ length: 12 }, (_, list) => [list]), fewer: Array.from({ length: 12 }, () => []) },
        ],
      },
    ],
  }

  it('takes the player out of the role', () => {
    const view = viewOf(vision, 0, 0, { side: 'both', band: null })!
    expect([view.league.games, view.league.wards]).toEqual([14, 0])
    expect(viewOf(vision, 0, null, { side: 'both', band: null })).toBeNull()
  })

  it('reads the marks of the chosen filter', () => {
    const marks = (side: 'both' | 'blue' | 'red', band: number | null) => viewOf(vision, 0, 0, { side, band })!.more
    expect([marks('both', null), marks('both', 0), marks('blue', null), marks('red', 2)]).toEqual([[0], [1], [4], [11]])
  })

  it('has an invented map of the right shape', () => {
    expect(isVision(exampleVision, ['Harbor', 'Summit'])).toBe(true)
    expect(isVision(exampleVision, ['Summit', 'Harbor'])).toBe(false)
    expect(isVision(null, [])).toBe(false)
  })
})

describe('names of the places', () => {
  /** Column and row from the own base. */
  it.each([
    [0, 0, 'own base'],
    [9, 9, 'enemy base'],
    [6, 2, 'river, dragon side'],
    [3, 6, 'river, Baron side'],
    [5, 4, 'river at mid lane'],
    [0, 6, 'top lane, own half'],
    [6, 1, 'bottom lane, own half'],
    [3, 9, 'top lane, enemy half'],
    [9, 4, 'bottom lane, enemy half'],
    [2, 2, 'mid lane, own half'],
    [2, 5, 'own jungle, top side'],
    [7, 5, 'enemy jungle, bottom side'],
  ])('column %i, row %i: %s', (column, row, name) => expect(placeOf(row * 10 + column)).toBe(name))

  it('cover the whole map: every square is in one place, and only in one', () => {
    const squares = PLACES.flatMap((place) => place.squares)
    expect(squares.toSorted((a, b) => a - b)).toEqual(Array.from({ length: 100 }, (_, square) => square))
    expect(new Set(PLACES.map(({ name }) => name)).size).toBe(PLACES.length)
    for (const { name, squares: own } of PLACES) for (const square of own) expect(placeOf(square)).toBe(name)
  })

  it('adds up the squares of a place, and lists each place once', () => {
    const map = mapOf(exampleVision.teams[1]!.team!, { side: 'both', band: null })
    const places = busiest(map, 20)
    expect(new Set(places.map(({ name }) => name)).size).toBe(places.length)
    expect(places.flatMap(({ squares }) => squares).reduce((sum, square) => sum + map.squares[square]!, 0)).toBe(map.wards)
    expect(busiest(map, 3)).toHaveLength(3)
  })
})
