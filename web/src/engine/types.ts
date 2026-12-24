/** Shared vocabulary of the series engine. Nothing in this folder may import React. */

export const ROLES = ['top', 'jungle', 'mid', 'bot', 'support'] as const
export type Role = (typeof ROLES)[number]

export const SIDES = ['us', 'them'] as const
export type Side = (typeof SIDES)[number]

export type ActionKind = 'pick' | 'ban'

/** One champion that a player can take, from the record or because the coach says so. */
export interface Light {
  championId: string
  /** Null when only the coach knows of it: a note has no games, and never becomes a statistic. */
  games: number | null
  lastPlayed: string | null
  /** Won, out of the games with a valid result. Missing where the file does not have it. */
  wins?: [won: number, decided: number]
  /** The coach added it: the record does not have it as a comfort pick. */
  added?: true
  /** Always with `added`: the coach wants the player to practice it, and nobody says that they can play it. */
  practice?: true
  /** The coach pointed at it. It changes no number. */
  marked?: true
}

/** A comfort champion with its games behind. */
export interface RecordLight extends Light {
  games: number
  lastPlayed: string
}

export interface Starter<L extends Light = Light> {
  role: Role
  /** Null when the team has not confirmed the spot. */
  player: string | null
  playerId: string | null
  /** The record belongs to another role, so it does not light this runway. */
  manualPool: boolean
  recordedGames: number
  recordedRole: Role | null
  windowGames: number
  /** Last day with a game in the data, in any role. Missing where the file does not have it. */
  lastPlayed?: string | null
  /** What the player can take. From the record, most recently used first; then what the coach added. */
  lights: L[]
  /** Comfort champions of the record that the coach took out. They do not count, and can come back. */
  removed?: L[]
  /** Champions the coach has written down, also those that the record holds by now. For the limit. */
  addedNotes?: number
  /** The coach put this player here: the projected lineup had another one. */
  changed?: true
}

export interface Team<L extends Light = Light> {
  name: string
  starters: Starter<L>[]
}

export type Lineups = Record<Side, Team>

export const otherSide = (side: Side): Side => (side === 'us' ? 'them' : 'us')
