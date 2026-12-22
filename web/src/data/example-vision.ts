/** Invented Control Wards for a clone without the match files. */
import { exampleScout } from './example-scout.ts'
import type { Vision, WardGrids } from './vision.ts'
import { ROLES } from '../engine/types.ts'

/** Wards around the river, a few in each half, and more on the dragon side. */
const grid = (strength: number) =>
  Array.from({ length: 100 }, (_, square) => {
    const [column, row] = [square % 10, Math.floor(square / 10)]
    if (square === 0) return 0
    const fromRiver = Math.abs(column + row - 9)
    const weight = [6, 4, 2, 1][fromRiver] ?? 0
    return Math.round(strength * weight * (column > row ? 1.4 : 1) * ((square % 7) / 6))
  })

const grids = (games: number, strength: number, more: number | null = null): WardGrids => {
  const squares = [0, 1].flatMap(() => [0.2, 0.7, 1].map((part) => grid(strength * part)))
  if (more !== null) for (const one of squares) one[more]! += Math.round(strength * 4)
  return {
    games: [games / 2, games / 2],
    wards: squares.flat().reduce((sum, count) => sum + count, 0),
    atBase: 12,
    squares,
  }
}

const nothing = () => Array.from({ length: 12 }, (): number[] => [])
const marked = (square: number) => nothing().map((_, list) => (list % 4 === 1 ? [] : [square]))

export const exampleVision: Vision = {
  schema: 1,
  bands: [
    [0, 10],
    [10, 20],
    [20, null],
  ],
  minimumWards: 10,
  roles: ROLES.map((role) => ({ role, ...grids(400, 9) })),
  teams: exampleScout.teams.map(({ name, starters }) => {
    const full = name === 'Summit'
    const stands = full ? 45 : null
    return {
      name,
      team: {
        ...grids(full ? 40 : 12, full ? 3 : 1, stands),
        more: full ? marked(45) : nothing(),
        fewer: nothing(),
        league: grids(180, 12),
      },
      players: starters.map(({ record }) =>
        record
          ? { role: record.role, ...grids(full ? 40 : 12, 1), more: nothing(), fewer: nothing() }
          : null,
      ),
    }
  }),
}
