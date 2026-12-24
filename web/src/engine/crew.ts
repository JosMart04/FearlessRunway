import type { Player } from '../data/players.ts'
import { ROLES, type Light, type RecordLight, type Role, type Starter, type Team } from './types.ts'

/** What the coach says about one champion of one player. */
export interface Note {
  championId: string
  /** To practice counts like added, and is never called a comfort pick. */
  change: 'added' | 'practice' | 'removed' | null
  marked: boolean
}

/** Everything the coach changed about the players. The record itself is never edited. */
export interface Crew {
  /** Who plays in a spot, only where it is not the projected starter: spot, then person. */
  seats: Readonly<Record<string, string>>
  /** By person and role: what somebody plays as top says nothing of their support. */
  notes: Readonly<Record<string, readonly Note[]>>
}

export const UNCHANGED: Crew = { seats: {}, notes: {} }

/** One of the 40 spots of the eight teams. */
export const seatOf = (team: string, role: Role) => `${team}:${role}`

/** A GRID ID. Players without games have none, so they go by the spot they were projected for. */
export const personOf = (team: string, { playerId, role }: Pick<Starter, 'playerId' | 'role'>) =>
  playerId ?? seatOf(team, role)

export const noteKey = (person: string, role: Role) => `${person}:${role}`

export type Edit = 'add' | 'practice' | 'remove' | 'mark' | 'unmark'

/** One change of the coach. A champion of the record is taken out or put back, never erased. */
export function editNotes(
  notes: readonly Note[],
  inRecord: boolean,
  championId: string,
  edit: Edit,
): readonly Note[] {
  const index = notes.findIndex((note) => note.championId === championId)
  const before = notes[index] ?? { championId, change: null, marked: false }
  const after: Note = {
    add: { ...before, change: inRecord ? null : ('added' as const) },
    practice: { ...before, change: inRecord ? null : ('practice' as const) },
    remove: { championId, change: inRecord ? ('removed' as const) : null, marked: false },
    mark: { ...before, marked: true },
    unmark: { ...before, marked: false },
  }[edit]
  const says = after.change !== null || after.marked
  if (index < 0) return says ? [...notes, after] : notes
  return says ? notes.with(index, after) : notes.toSpliced(index, 1)
}

/**
 * Champions that the coach added to one player, for the limit. It counts what is written and not what
 * shows: one that the record has come to hold is not lit as added any more, and its note is still there.
 */
export const countAdded = (notes: readonly Note[]): number => notes.filter(isAdded).length

const isAdded = ({ change }: Note) => change === 'added' || change === 'practice'

/** The same crew with other notes for one player in one role. */
export function withNotes(crew: Crew, key: string, notes: readonly Note[]): Crew {
  const { [key]: _, ...others } = crew.notes
  return { ...crew, notes: notes.length > 0 ? { ...others, [key]: notes } : others }
}

/** The pool of a player after the notes of the coach. */
export function applyNotes(starter: Starter<RecordLight>, notes: readonly Note[] = []): Starter {
  if (notes.length === 0) return starter
  const noteOf = new Map(notes.map((note) => [note.championId, note]))
  const recorded = new Set(starter.lights.map((light) => light.championId))
  const gone = ({ championId }: Light) => noteOf.get(championId)?.change === 'removed'
  const kept: Light[] = starter.lights
    .filter((light) => !gone(light))
    .map((light) => (noteOf.get(light.championId)?.marked ? { ...light, marked: true } : light))
  const added = notes
    .filter((note) => isAdded(note) && !recorded.has(note.championId))
    .map(({ championId, change, marked }): Light => ({
      championId,
      games: null,
      lastPlayed: null,
      added: true,
      ...(change === 'practice' && { practice: true }),
      ...(marked && { marked: true }),
    }))
  return {
    ...starter,
    lights: [...kept, ...added],
    removed: starter.lights.filter(gone),
    addedNotes: countAdded(notes),
  }
}

/** A player of the dataset in a spot. In another role than the usual one, the runway starts empty. */
export const starterFrom = (player: Player, role: Role): Starter<RecordLight> => ({
  role,
  player: player.name,
  playerId: player.id,
  manualPool: player.role !== role,
  recordedGames: player.recordedGames,
  recordedRole: player.role,
  windowGames: player.windowGames,
  lastPlayed: player.lastPlayed,
  lights:
    player.role === role
      ? player.champions.map(({ championId, games, wins, lastPlayed }) => ({ championId, games, wins, lastPlayed }))
      : [],
})

type Teams = readonly Team<RecordLight>[]

/** The projected starter of every spot, by person. */
const projected = (teams: Teams) =>
  new Map(
    teams.flatMap(({ name, starters }) =>
      starters.map((starter) => [personOf(name, starter), { team: name, starter }] as const),
    ),
  )

/** Who is in each spot now. */
export function seatsNow(teams: Teams, seats: Crew['seats']): Map<string, string> {
  return new Map(
    teams.flatMap(({ name, starters }) =>
      starters.map((starter) => {
        const seat = seatOf(name, starter.role)
        return [seat, seats[seat] ?? personOf(name, starter)] as const
      }),
    ),
  )
}

/** The spot of a person in any of the eight teams, or null when they are in none. */
export const seatOfPerson = (teams: Teams, seats: Crew['seats'], person: string): string | null =>
  [...seatsNow(teams, seats)].find(([, other]) => other === person)?.[0] ?? null

/** People in two spots at once. The app never makes one, but a file could. */
export function inTwoSpots(teams: Teams, seats: Crew['seats']): { person: string; spots: string[] }[] {
  const spotsOf = new Map<string, string[]>()
  for (const [seat, person] of seatsNow(teams, seats)) {
    spotsOf.set(person, [...(spotsOf.get(person) ?? []), seat])
  }
  return [...spotsOf]
    .filter(([, spots]) => spots.length > 1)
    .map(([person, spots]) => ({ person, spots }))
}

/**
 * Puts a person in a spot. If they already had one, whoever was here takes it: nobody is ever in
 * two spots. Spots that end up with their projected starter leave no trace.
 */
export function seatPerson(teams: Teams, crew: Crew, seat: string, person: string): Crew {
  const now = seatsNow(teams, crew.seats)
  const from = seatOfPerson(teams, crew.seats, person)
  const seats = { ...crew.seats, [seat]: person, ...(from && { [from]: now.get(seat)! }) }
  const own = seatsNow(teams, {})
  return {
    ...crew,
    seats: Object.fromEntries(Object.entries(seats).filter(([where, who]) => own.get(where) !== who)),
  }
}

/** The same changes made one by one, as swaps: whoever would be in two spots ends up in the last. */
export const settleSeats = (teams: Teams, seats: Crew['seats']): Crew['seats'] =>
  Object.entries(seats).reduce(
    (crew, [seat, person]) => seatPerson(teams, crew, seat, person),
    UNCHANGED,
  ).seats

/**
 * The eight teams as the coach has them. Without the file of the players there is nobody to put in
 * a spot, so the projected lineups stay; the notes do not need it.
 */
export function rosterOf(teams: Teams, crew: Crew, players: ReadonlyMap<string, Player> | null): Team[] {
  if (crew === UNCHANGED) return teams as Team[]
  const people = projected(teams)
  return teams.map((team) => ({
    ...team,
    starters: team.starters.map((own): Starter => {
      const { role } = own
      const asked = (players && crew.seats[seatOf(team.name, role)]) ?? personOf(team.name, own)
      const person = people.has(asked) || players?.has(asked) ? asked : personOf(team.name, own)
      const known = people.get(person)?.starter
      const player = players?.get(person)
      const record =
        known?.role === role
          ? known
          : player
            ? { ...starterFrom(player, role), player: known?.player ?? player.name }
            : known
              ? { ...known, role, lights: [] }
              : own
      const starter = applyNotes(record, crew.notes[noteKey(person, role)])
      return record === own ? starter : { ...starter, changed: true }
    }),
  }))
}

/** The person behind a starter who may have changed spots. */
export function personIn(teams: Teams, crew: Crew, team: string, role: Role): string {
  return seatsNow(teams, crew.seats).get(seatOf(team, role))!
}

/** What the coach would lose by going back to the original data. */
export const changesOf = ({ seats, notes }: Crew) => ({
  pools: Object.keys(notes).length,
  spots: Object.keys(seats).length,
})

export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role)
