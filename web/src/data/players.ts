import type { Role } from '../engine/types.ts'
import type { Count } from './scout.ts'

/** One comfort champion of a player in the last 365 days. */
export interface PlayedChampion {
  championId: string
  games: number
  /** Won, out of the games with a valid result. */
  wins: Count
  lastPlayed: string
  /** Positions in `Players.leagues`. */
  leagues: number[]
}

export interface Player {
  id: string
  name: string
  /** The most frequent one across their games. */
  role: Role | null
  /** Last team, as a position in `Players.teams`. */
  team: number
  recordedGames: number
  windowGames: number
  lastPlayed: string
  /** Most recently used first. */
  champions: PlayedChampion[]
}

/** Two players who were on the same team in many games, ever since the data starts. */
export interface Duo {
  /** Positions in `Players.players`. */
  players: [number, number]
  games: number
  wins: Count
  teams: number[]
  lastPlayed: string
}

/** Contents of players.json, written by `ingest/players.py`. */
export interface Players {
  schema: 1
  /** Games together that a duo needs. */
  duoGames: number
  leagues: string[]
  teams: string[]
  players: Player[]
  duos: Duo[]
}

export function isPlayers(value: unknown): value is Players {
  const file = value as Partial<Players> | null
  return (
    file?.schema === 1 &&
    Array.isArray(file.leagues) &&
    Array.isArray(file.teams) &&
    Array.isArray(file.duos) &&
    Array.isArray(file.players) &&
    file.players.every((player) => typeof player.id === 'string' && Array.isArray(player.champions))
  )
}

export const playersById = ({ players }: Players): Map<string, Player> =>
  new Map(players.map((player) => [player.id, player]))
