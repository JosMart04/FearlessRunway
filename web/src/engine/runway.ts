import { TURNS } from './draft.ts'
import { pickSlot, playedBefore, type GameDraft, type Series } from './series.ts'
import type { Light, Lineups, Role, Side, Starter } from './types.ts'

/** Below this many games in the window, few lights say more about the record than the player. */
export const MINIMUM_GAMES = 15

export type LightState =
  | { kind: 'available' }
  /** This role's pick in this game. */
  | { kind: 'picked' }
  /** Played in this game or an earlier one: dark for the rest of the series. */
  | { kind: 'used'; game: number }
  /** Banned in this game only. */
  | { kind: 'banned' }

export type RunwayLight = Light & { state: LightState }

/** Why a runway cannot be judged by its lights, or 'known' when it can. */
export type RecordStatus =
  | 'known'
  | 'small-sample'
  | 'open-spot'
  | 'no-games'
  | 'no-recent-games'
  | 'new-role'

/** 5 or more, 3 to 4, 0 to 2. Without enough games on record there is no level at all. */
export type Level = 'clear' | 'low' | 'critical' | 'unknown'

export interface Runway {
  side: Side
  starter: Starter
  lights: RunwayLight[]
  /** Comfort champions still available in this game. */
  left: number
  /** Champion this role has already picked in this game. */
  picked: string | null
  /** Earlier game where the picked champion was already played: the pick no longer holds. */
  pickedBefore: number | null
  /** Comfort champions the role has to choose from: when it picked, or now if it has not. */
  options: number
  record: RecordStatus
  level: Level
}

export function recordOf(starter: Starter): RecordStatus {
  if (starter.player === null) return 'open-spot'
  if (starter.recordedGames === 0) return 'no-games'
  if (starter.manualPool) return 'new-role'
  if (starter.windowGames === 0) return 'no-recent-games'
  return starter.windowGames < MINIMUM_GAMES ? 'small-sample' : 'known'
}

export function levelOf(options: number, record: RecordStatus): Level {
  if (record !== 'known') return 'unknown'
  if (options >= 5) return 'clear'
  return options >= 3 ? 'low' : 'critical'
}

/** What happened to each champion in a game, counting only the turns before `until`. */
export function draftStates(
  draft: GameDraft,
  game: number,
  played: ReadonlyMap<string, number>,
  until: number = TURNS.length,
): Map<string, LightState> {
  const states = new Map<string, LightState>()
  draft.slots.slice(0, until).forEach((placement, slot) => {
    if (!placement) return
    const state: LightState =
      TURNS[slot]!.kind === 'pick' ? { kind: 'used', game } : { kind: 'banned' }
    states.set(placement.championId, state)
  })
  // Fearless wins over anything placed later by mistake.
  for (const [championId, earlier] of played) states.set(championId, { kind: 'used', game: earlier })
  return states
}

/** Comfort champions left. The base count behind every runway. */
export const countLeft = (
  pool: Iterable<string>,
  states: ReadonlyMap<string, LightState>,
): number => [...pool].filter((championId) => !states.has(championId)).length

export function runway(series: Series, game: number, side: Side, starter: Starter): Runway {
  const draft = series.games[game]!
  const played = playedBefore(series, game)
  const states = draftStates(draft, game, played)
  const pool = starter.lights.map((light) => light.championId)
  const left = countLeft(pool, states)

  const slot = pickSlot(draft, side, starter.role)
  const options =
    slot === null ? left : countLeft(pool, draftStates(draft, game, played, slot))
  const record = recordOf(starter)
  const picked = slot === null ? null : draft.slots[slot]!.championId
  const pickedBefore = picked === null ? null : (played.get(picked) ?? null)
  const stateOf = (championId: string): LightState =>
    championId === picked && pickedBefore === null
      ? { kind: 'picked' }
      : (states.get(championId) ?? { kind: 'available' })

  return {
    side,
    starter,
    lights: starter.lights.map((light) => ({
      ...light,
      state: stateOf(light.championId),
    })),
    left,
    picked,
    pickedBefore,
    options,
    record,
    level: levelOf(options, record),
  }
}

export const teamRunways = (series: Series, game: number, side: Side, lineups: Lineups): Runway[] =>
  lineups[side].starters.map((starter) => runway(series, game, side, starter))

export const starterOf = (lineups: Lineups, side: Side, role: Role): Starter =>
  lineups[side].starters.find((starter) => starter.role === role)!
