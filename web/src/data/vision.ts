import type { Role } from '../engine/types.ts'

/** Control Wards in the 100 squares of the map, from the own base to the enemy one. */
export interface WardGrids {
  /** On blue side and on red side, also those without wards. */
  games: [number, number]
  wards: number
  /** Recorded with the player at the own base. They are not on the map. */
  atBase: number
  /** Blue side in each stretch of the game, then red side. */
  squares: number[][]
}

/** Squares with clearly more or fewer wards per game than the league, one list per filter. */
interface Marked {
  more: number[][]
  fewer: number[][]
}

/** Contents of vision.json, written by `ingest/vision.py`. */
export interface Vision {
  schema: 1
  /** Minutes of each stretch, from and to. */
  bands: [from: number, to: number | null][]
  minimumWards: number
  /** Every player of each usual role. The league of a player is the role without that player. */
  roles: (WardGrids & { role: Role })[]
  /** The same teams as the planner, in the same order. */
  teams: {
    name: string
    team: (WardGrids & Marked & { league: WardGrids }) | null
    players: ((WardGrids & Marked & { role: Role }) | null)[]
  }[]
}

export function isVision(value: unknown, teams: string[]): value is Vision {
  const vision = value as Partial<Vision> | null
  return (
    vision?.schema === 1 &&
    vision.bands?.length === 3 &&
    vision.roles?.length === 5 &&
    vision.teams?.length === teams.length &&
    vision.teams.every(
      ({ name, team, players }, index) =>
        name === teams[index] &&
        players.length === 5 &&
        [team, team?.league, ...players].every((view) => !view || view.squares.length === 6),
    )
  )
}
