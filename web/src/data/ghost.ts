import { ROLES, type Role } from '../engine/types.ts'

/** What pros picked in one role, in the last games of the data. */
export interface RolePicks {
  picks: number
  champions: [championId: string, picks: number][]
}

/** Hits of a list, and the 95% interval of its rate in whole percentages. */
export interface Hits {
  hits: number
  picks: number
  low: number
  high: number
}

/** Contents of ghost.json, written by `ingest/ghost.py`. */
export interface Ghost {
  schema: 1
  games: number
  /** Of the first and the last of those games. */
  days: [string, string]
  leagues: string[]
  roles: Record<Role, RolePicks>
  /** Champions that a projected starter used in one single game of the year. */
  once: Record<string, string[]>
  /** The test of the same list on real drafts. Null where there was nothing to test on. */
  measured: {
    season: string
    series: number
    five: Hits
    three: Hits
    /** Hits among five where the first role of the list was right too. */
    role: number
    /** Among five, in the first split alone. */
    opening: Hits
    /** Of a thousand picks, how many five champions at random would have had. */
    chance: number
  } | null
}

export function isGhost(value: unknown): value is Ghost {
  const ghost = value as Partial<Ghost> | null
  return (
    ghost?.schema === 1 &&
    ghost.days?.length === 2 &&
    Array.isArray(ghost.leagues) &&
    typeof ghost.once === 'object' &&
    ROLES.every((role) => Array.isArray(ghost.roles?.[role]?.champions)) &&
    (ghost.measured === null || typeof ghost.measured?.five?.hits === 'number')
  )
}
