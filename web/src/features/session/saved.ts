import type { Player } from '../../data/players.ts'
import type { Planner } from '../../data/planner.ts'
import { championIds } from '../../engine/champions.ts'
import {
  countAdded,
  inTwoSpots,
  isRole,
  personOf,
  seatOf,
  settleSeats,
  UNCHANGED,
  type Crew,
  type Note,
} from '../../engine/crew.ts'
import { TURNS, turnSide } from '../../engine/draft.ts'
import {
  createSeries,
  GAMES,
  type Format,
  type GameDraft,
  type Placement,
  type Series,
} from '../../engine/series.ts'
import type { Role, Side } from '../../engine/types.ts'
import { exampleState, startPlan, versionOf, type Plan } from '../runway/plan.ts'

/**
 * What the coach did, as text: for the storage of the browser and for a file. It holds IDs and
 * choices, never a statistic, so nothing written in it can pass for the record.
 */
export const VERSION = 3
/**
 * The same without anything to practice. A plan that has none is still written with it, letter by letter as
 * before, so whoever has the app of before can open it.
 */
const PLAIN = 2
/** The one of before the notes and the second plan. What somebody saved with it still opens. */
const FIRST = 1
const APP = 'FearlessRunway'
/** Far more than anybody can write by hand here. */
export const MAX_LENGTH = 64 * 1024
/** Champions that the coach can add to one player. */
export const MAX_ADDED = 20
/** What fits on the sheet of the staff. */
export const NOTES = { characters: 600, lines: 8 }

export interface Work {
  plan: Plan
  /** The game on the screen. */
  game: number
}

/** What could not be used, and was left out. */
export type Problem =
  | 'size'
  | 'damaged'
  | 'other-app'
  | 'version'
  | 'matchup'
  | 'series'
  | 'lineups'
  /** Everybody in the lineups is known, but somebody is in two spots. */
  | 'two-spots'
  | 'pools'
  /** The plan that was not open. */
  | 'other-plan'
  | 'notes'

export type Double = ReturnType<typeof inTwoSpots>[number]

export interface Known {
  planner: Planner
  /** Without their file, a player of the dataset cannot be told from a wrong ID: it stays. */
  players: ReadonlyMap<string, Player> | null
}

export function write({ plan, game }: Work, { teams }: Planner): string {
  const { crew, twin } = plan
  const seriesOf = (one: Pick<Plan, 'series' | 'example'>, open: number) => ({
    format: one.series.format,
    games: one.series.games.map(({ firstPick, firstPickAssumed, slots }) => ({
      firstPick,
      assumed: firstPickAssumed,
      turns: slots.map((placement) => placement && [placement.championId, placement.role]),
    })),
    example: exampleState(one),
    open,
  })
  return JSON.stringify({
    app: APP,
    version: Object.values(crew.notes).some((notes) => notes.some(({ change }) => change === 'practice')) ? VERSION : PLAIN,
    matchup: [teams[plan.teams.us]!.name, teams[plan.teams.them]!.name],
    // Going from five games to three can leave the screen on a game that is gone.
    series: seriesOf(plan, Math.min(game, plan.series.games.length - 1)),
    plan: versionOf(plan),
    other: twin ? seriesOf(twin, 0) : null,
    notes: plan.notes ?? '',
    lineups: crew.seats,
    pools: Object.fromEntries(
      Object.entries(crew.notes).map(([key, notes]) => [
        key,
        notes.map(({ championId, change, marked }) => [championId, change, marked]),
      ]),
    ),
  })
}

/** Nothing to save: the coach has changed nothing, or took everything back. */
export const isOriginal = (plan: Plan, planner: Planner): boolean =>
  write({ plan, game: 0 }, planner) === write({ plan: startPlan().present, game: 0 }, planner)

type Fields = Record<string, unknown>

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Exactly these fields: anything else was not written by this app. */
const hasOnly = (value: unknown, names: string[]): value is Fields =>
  isFields(value) &&
  Object.keys(value).length === names.length &&
  names.every((name) => Object.hasOwn(value, name))

/**
 * Reads what was saved, trusting nothing: every value has to be one this app could have written about
 * the teams, players and champions it knows. A part that fails is left out whole and named.
 */
export function read(
  text: string,
  known: Known,
  /** Settles anybody in two spots with a swap. Only after asking. */
  { swap = false } = {},
): Work & { problems: Problem[]; doubles: Double[] } {
  const start = startPlan().present
  const nothing = (problem: Problem) => ({ plan: start, game: 0, problems: [problem], doubles: [] })
  if (text.length > MAX_LENGTH) return nothing('size')
  let file: unknown
  try {
    file = JSON.parse(text)
  } catch {
    return nothing('damaged')
  }
  if (!isFields(file) || file['app'] !== APP) return nothing('other-app')
  const isFirst = file['version'] === FIRST
  if (!isFirst && file['version'] !== PLAIN && file['version'] !== VERSION) return nothing('version')
  const fields = ['app', 'version', 'matchup', 'series', 'lineups', 'pools']
  if (!hasOnly(file, isFirst ? fields : [...fields, 'plan', 'other', 'notes'])) return nothing('damaged')

  const problems: Problem[] = []
  const championOf = championIds(known.planner.champions)

  const teams = readMatchup(file['matchup'], known.planner)
  if (!teams) problems.push('matchup')
  // The picks belong to those two teams: without them they say nothing.
  const series = teams && readSeries(file['series'], championOf)
  if (teams && !series) problems.push('series')
  const second = !series || isFirst ? {} : readTwin(file, series.series.format, championOf)
  if (!second) problems.push('other-plan')
  const written = !teams || isFirst ? '' : readStaffNotes(file['notes'])
  if (written === null) problems.push('notes')
  let seats = readSeats(file['lineups'], known)
  if (!seats) problems.push('lineups')
  const doubles = seats ? inTwoSpots(known.planner.teams, seats) : []
  if (seats && doubles.length > 0) {
    if (swap) seats = settleSeats(known.planner.teams, seats)
    else {
      seats = null
      problems.push('two-spots')
    }
  }
  const notes = readNotes(file['pools'], known, championOf, file['version'] === VERSION)
  if (!notes) problems.push('pools')

  const crew: Crew = { seats: seats ?? {}, notes: notes ?? {} }
  const empty = Object.keys(crew.seats).length + Object.keys(crew.notes).length === 0
  return {
    plan: {
      teams: teams ?? start.teams,
      series: series?.series ?? start.series,
      example: series?.example ?? null,
      crew: empty ? UNCHANGED : crew,
      ...(written && { notes: written }),
      ...second,
    },
    game: series?.open ?? 0,
    problems,
    doubles,
  }
}

function readMatchup(value: unknown, { teams }: Planner): Plan['teams'] | null {
  if (!Array.isArray(value) || value.length !== 2) return null
  const [us, them] = value.map((name) => teams.findIndex((team) => team.name === name))
  return us! >= 0 && them! >= 0 && us !== them ? { us: us!, them: them! } : null
}

/** The ID of a champion this app knows, or null. */
type ChampionOf = (id: unknown) => string | null

function readSeries(value: unknown, championOf: ChampionOf) {
  if (!hasOnly(value, ['format', 'games', 'example', 'open'])) return null
  const { format, games, example, open } = value
  if (format !== 'bo3' && format !== 'bo5') return null
  if (!Array.isArray(games) || games.length !== GAMES[format]) return null
  const drafts = games.map((game) => readGame(game, championOf))
  if (drafts.some((draft) => !draft)) return null
  if (!Number.isInteger(open)) return null
  if (example !== 'none' && example !== 'original' && example !== 'edited') return null
  const series: Series = { format: format as Format, games: drafts as GameDraft[] }
  // Of an edited example only that it was one matters, not what the rule had filled in.
  const from = example === 'none' ? null : example === 'original' ? series : createSeries(series.format)
  // Which game was on the screen is not worth the series: the app has saved one that was gone.
  return { series, example: from, open: (open as number) in games ? (open as number) : games.length - 1 }
}

/** The plan that was not open. It has to be of the same series: as many games as the other one. */
function readTwin(file: Fields, format: Format, championOf: ChampionOf): Pick<Plan, 'twin'> | null {
  const { plan: open, other } = file
  if (open !== 'a' && open !== 'b') return null
  if (other === null) return open === 'a' ? {} : null
  const twin = readSeries(other, championOf)
  if (!twin || twin.series.format !== format) return null
  return { twin: { series: twin.series, example: twin.example, open } }
}

/**
 * What could hide text, or turn it around, on the screen or on paper. Line breaks stay, and so does
 * what joins two emojis in one.
 */
const HIDDEN = /(?![\n\u200d])[\p{Cc}\p{Cf}\u2028\u2029]/u

function readStaffNotes(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > NOTES.characters || HIDDEN.test(value)) return null
  return value.split('\n').length > NOTES.lines ? null : value
}

/** What somebody types or pastes, as a note that can be saved: plain text that fits. */
export function toNotes(text: string): string {
  return text
    .replaceAll(/\r\n?|[\u2028\u2029]/g, '\n')
    .replaceAll('\t', ' ')
    .replaceAll(new RegExp(HIDDEN, 'gu'), '')
    .split('\n')
    .slice(0, NOTES.lines)
    .join('\n')
    .slice(0, NOTES.characters)
    // Cut in the middle of an emoji, half of it would be left.
    .replace(/[\ud800-\udbff]$/, '')
}

function readGame(value: unknown, championOf: ChampionOf): GameDraft | null {
  if (!hasOnly(value, ['firstPick', 'assumed', 'turns'])) return null
  const { firstPick, assumed, turns } = value
  if (firstPick !== 'us' && firstPick !== 'them') return null
  if (typeof assumed !== 'boolean' || !Array.isArray(turns) || turns.length !== TURNS.length) return null
  const used = new Set<string>()
  const slots: (Placement | null)[] = []
  for (const [slot, turn] of turns.entries()) {
    if (turn === null) {
      slots.push(null)
      continue
    }
    if (!Array.isArray(turn) || turn.length !== 2) return null
    const [saved, role] = turn as [unknown, unknown]
    const championId = championOf(saved)
    if (championId === null) return null
    const isPick = TURNS[slot]!.kind === 'pick'
    if (isPick ? !isRole(role) : role !== null) return null
    // One champion per draft, and one pick per role of each team.
    const spot = `${turnSide(slot, firstPick as Side)} ${String(role)}`
    if (used.has(championId) || (isPick && used.has(spot))) return null
    used.add(championId)
    if (isPick) used.add(spot)
    slots.push({ championId, role: role as Role | null })
  }
  return { firstPick, firstPickAssumed: assumed, slots }
}

const PLAYER_ID = /^[\w-]{1,40}$/

/** Someone this app can name: a projected starter, or a player of the dataset. */
const isPerson = (person: unknown, { planner, players }: Known): person is string =>
  typeof person === 'string' &&
  (planner.teams.some(({ name, starters }) => starters.some((one) => personOf(name, one) === person)) ||
    (players ? players.has(person) : PLAYER_ID.test(person)))

function readSeats(value: unknown, known: Known): Crew['seats'] | null {
  if (!isFields(value)) return null
  const { teams } = known.planner
  const all = new Set(teams.flatMap(({ name, starters }) => starters.map(({ role }) => seatOf(name, role))))
  const entries = Object.entries(value)
  if (!entries.every(([seat, person]) => all.has(seat) && isPerson(person, known))) return null
  return Object.fromEntries(entries) as Record<string, string>
}

function readNotes(
  value: unknown,
  known: Known,
  championOf: ChampionOf,
  /** Only the last version knows of champions to practice. */
  hasPractice: boolean,
): Crew['notes'] | null {
  if (!isFields(value)) return null
  const pools: [string, Note[]][] = []
  for (const [key, list] of Object.entries(value)) {
    const cut = key.lastIndexOf(':')
    if (!isRole(key.slice(cut + 1)) || !isPerson(key.slice(0, cut), known)) return null
    if (!Array.isArray(list) || list.length === 0) return null
    const notes: Note[] = []
    for (const entry of list) {
      if (!Array.isArray(entry) || entry.length !== 3) return null
      const [saved, change, marked] = entry as unknown[]
      const championId = championOf(saved)
      if (championId === null) return null
      const isPractice = hasPractice && change === 'practice'
      if (change !== 'added' && change !== 'removed' && change !== null && !isPractice) return null
      if (typeof marked !== 'boolean' || (change === null && !marked)) return null
      if (notes.some((note) => note.championId === championId)) return null
      notes.push({ championId, change: change as Note['change'], marked })
    }
    if (countAdded(notes) > MAX_ADDED) return null
    pools.push([key, notes])
  }
  return Object.fromEntries(pools)
}
