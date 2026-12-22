/** Shared vocabulary of the series engine. Nothing in this folder may import React. */

export const ROLES = ['top', 'jungle', 'mid', 'bot', 'support'] as const
export type Role = (typeof ROLES)[number]

export const SIDES = ['us', 'them'] as const
export type Side = (typeof SIDES)[number]

export type ActionKind = 'pick' | 'ban'

/** One comfort champion of one player. */
export interface Light {
  championId: string
  games: number
  lastPlayed: string
}

export interface Starter {
  role: Role
  /** Null when the team has not confirmed the spot. */
  player: string | null
  playerId: string | null
  /** The record belongs to another role, so it does not light this runway. */
  manualPool: boolean
  recordedGames: number
  recordedRole: Role | null
  windowGames: number
  /** Most recently used first. */
  lights: Light[]
}

export interface Team {
  name: string
  starters: Starter[]
}

export type Lineups = Record<Side, Team>

export const otherSide = (side: Side): Side => (side === 'us' ? 'them' : 'us')
