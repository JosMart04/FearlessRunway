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
  /** The same two counts with the record alone, as if the coach had written nothing. */
  recorded: { options: number; left: number }
  /** What the coach did to the options: how many are theirs, how many are to practice, and how many they took out. */
  changes: { added: number; practice: number; removed: number }
  /** The coach added or removed champions, whether or not they are still there to choose. */
  edited: boolean
  record: RecordStatus
  level: Level
}

/**
 * The coach wrote what this player can take, whatever the record holds. What is only to practice is no such list:
 * it counts, and can lower an alert, but never raises one where nobody knows what the player takes.
 */
export const hasList = ({ lights }: Starter): boolean => lights.some((light) => light.added && !light.practice)

/** Nothing lights this runway but what the player has to practice. */
export const isOnlyPractice = ({ lights }: Starter): boolean => lights.length > 0 && lights.every((light) => light.practice)

/** There is something to count: enough games on record, or the list of the coach. */
export const isCounted = ({ record, starter }: Pick<Runway, 'record' | 'starter'>): boolean =>
  record === 'known' || hasList(starter)

/** Nobody knows what the player takes, and the coach has only marked what to practice: as unknown as without it. */
export const isStillUnknown = (view: Pick<Runway, 'record' | 'starter'>): boolean =>
  !isCounted(view) && isOnlyPractice(view.starter)

export function recordOf(starter: Starter): RecordStatus {
  if (starter.player === null) return 'open-spot'
  if (starter.recordedGames === 0) return 'no-games'
  if (starter.manualPool) return 'new-role'
  if (starter.windowGames === 0) return 'no-recent-games'
  return starter.windowGames < MINIMUM_GAMES ? 'small-sample' : 'known'
}

/** The alert counts options, wherever they come from. A short record alone is not enough to judge. */
export function levelOf(options: number, record: RecordStatus, listed = false): Level {
  if (record !== 'known' && !listed) return 'unknown'
  if (options >= 5) return 'clear'
  return options >= 3 ? 'low' : 'critical'
}

const SHORTEST: Level[] = ['critical', 'low', 'clear', 'unknown']
/** The alert that the record alone would have, without anything that the coach wrote. */
export const recordLevel = ({ recorded, record }: Pick<Runway, 'recorded' | 'record'>): Level => levelOf(recorded.options, record)
/** What the coach wrote makes the alert milder than the record alone. The rule of the alert does not change for it. */
export const isMilder = ({ level, recorded, record }: Pick<Runway, 'level' | 'recorded' | 'record'>): boolean =>
  record === 'known' && SHORTEST.indexOf(level) > SHORTEST.indexOf(levelOf(recorded.options, record))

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

/** Comfort picks on record, as if the coach had written nothing and before any draft takes from them. */
export const recordSize = ({ lights, removed = [] }: Starter): number =>
  lights.filter((light) => !light.added).length + removed.length

/** Comfort champions left. The base count behind every runway. */
export const countLeft = (
  pool: Iterable<string>,
  states: ReadonlyMap<string, LightState>,
): number => [...pool].filter((championId) => !states.has(championId)).length

/**
 * What is not open for a role in a game, at its own turn: what was played before, and the turns of that draft that
 * came first. Without a pick yet, the whole draft that is there. It is what "counts in Game N" means everywhere.
 */
export function takenAtTurn(series: Series, game: number, side: Side, role: Role): ReadonlyMap<string, LightState> {
  const draft = series.games[game]!
  return draftStates(draft, game, playedBefore(series, game), pickSlot(draft, side, role) ?? undefined)
}

export function runway(series: Series, game: number, side: Side, starter: Starter): Runway {
  const draft = series.games[game]!
  const played = playedBefore(series, game)
  const states = draftStates(draft, game, played)
  const pool = starter.lights.map((light) => light.championId)
  const removed = starter.removed ?? []
  const listed = hasList(starter)
  const edited = removed.length > 0 || starter.lights.some((light) => light.added)
  const recordPool = edited
    ? [...starter.lights.filter((light) => !light.added), ...removed].map((light) => light.championId)
    : pool

  const slot = pickSlot(draft, side, starter.role)
  const atPick = takenAtTurn(series, game, side, starter.role)
  const count = (champions: string[]) => ({
    options: countLeft(champions, atPick),
    left: countLeft(champions, states),
  })
  const { options, left } = count(pool)
  const record = recordOf(starter)
  const own = starter.lights.filter((light) => light.added && !atPick.has(light.championId))
  const practice = own.filter((light) => light.practice).length
  const recorded = edited ? count(recordPool) : { options, left }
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
    recorded,
    changes: { added: own.length - practice, practice, removed: recorded.options + own.length - options },
    edited,
    record,
    level: levelOf(options, record, listed),
  }
}

export const teamRunways = (series: Series, game: number, side: Side, lineups: Lineups): Runway[] =>
  lineups[side].starters.map((starter) => runway(series, game, side, starter))

export const starterOf = (lineups: Lineups, side: Side, role: Role): Starter =>
  lineups[side].starters.find((starter) => starter.role === role)!
