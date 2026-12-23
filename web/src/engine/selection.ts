import type { Count, Scout, SelectionRow } from '../data/scout.ts'
import { rateOf } from './scout.ts'

/**
 * Whether the side or the draft order goes with winning. The same rules as `ingest/selection.py`,
 * counted here from the list of games, so that a number and its list cannot disagree.
 */

/** Games by position in the list: the ones where it happened, and the rest of those that count. */
export interface Tally {
  seen: number[]
  rest: number[]
}

export const countTally = ({ seen, rest }: Tally): Count => [seen.length, seen.length + rest.length]

/** 95% Wilson interval of a rate. */
export function wilson([times, games]: Count): [low: number, high: number] {
  if (games === 0) return [0, 1]
  const z = 1.959964
  const rate = times / games
  const scale = 1 + (z * z) / games
  const center = (rate + (z * z) / (2 * games)) / scale
  const reach = (z * Math.sqrt((rate * (1 - rate)) / games + (z * z) / (4 * games * games))) / scale
  return [Math.max(0, center - reach), Math.min(1, center + reach)]
}

const HALF = 0.5
/** Game 1s that a team needs on each side to be compared with itself. */
const EDGE_GAMES = 10

/** What First Selection gives: the blue side, or the first pick. */
export const CHOICES = ['side', 'order'] as const
export type Choice = (typeof CHOICES)[number]

const blueWon = (row: SelectionRow) => row[4]
const firstWon = (row: SelectionRow) => row[4] === row[5]
/** The team that had it, as a position in the list of opponents. */
const holderOf = (row: SelectionRow, choice: Choice) => (choice === 'side' || row[5] ? row[1] : row[2])
const winnerOf = (row: SelectionRow) => (row[4] ? row[1] : row[2])

function tally(
  rows: readonly SelectionRow[],
  happened: (row: SelectionRow, index: number) => boolean,
  counts: (row: SelectionRow, index: number) => boolean = () => true,
): Tally {
  const result: Tally = { seen: [], rest: [] }
  rows.forEach((row, index) => {
    if (counts(row, index)) result[happened(row, index) ? 'seen' : 'rest'].push(index)
  })
  return result
}

export interface LeagueEdge {
  all: Tally
  /** Nothing in the series came before these games. */
  first: Tally
  /** Only the series where both teams had it at some point. */
  changed: Tally
  changedSeries: number
  /** 1 for blue side or first pick, -1 against it, 0 when it cannot be told. */
  edge: Edge
}

export type Edge = -1 | 0 | 1

const above = (count: Count): Edge => {
  const [low, high] = wilson(count)
  return low > HALF ? 1 : high < HALF ? -1 : 0
}

/** Clear only if the three counts agree, and the first two leave no doubt. */
export function edgeOf(all: Count, first: Count, changed: Count): Edge {
  const side = above(all)
  if (side === 0 || above(first) !== side || changed[1] === 0) return 0
  return (rateOf(changed) - HALF) * side > 0 ? side : 0
}

export function leagueEdge(rows: readonly SelectionRow[], choice: Choice): LeagueEdge {
  const won = choice === 'side' ? blueWon : firstWon
  const holders = new Map<number, Set<number>>()
  for (const row of rows) {
    holders.set(row[6], (holders.get(row[6]) ?? new Set()).add(holderOf(row, choice)))
  }
  const both = (row: SelectionRow) => holders.get(row[6])!.size === 2
  const all = tally(rows, won)
  const first = tally(rows, won, (row) => row[3] === 1)
  const changed = tally(rows, won, both)
  return {
    all,
    first,
    changed,
    changedSeries: [...holders.values()].filter((teams) => teams.size === 2).length,
    edge: edgeOf(countTally(all), countTally(first), countTally(changed)),
  }
}

/** The game before in the same series, for every game after the first. */
function beforeOf(rows: readonly SelectionRow[]) {
  const games = new Map(rows.map((row) => [`${row[6]} ${row[3]}`, row]))
  return (row: SelectionRow) => games.get(`${row[6]} ${row[3] - 1}`)
}

/** After each game, whether the team that won it was on blue in the next one. */
export function winnerOnBlue(rows: readonly SelectionRow[]): Tally {
  const before = beforeOf(rows)
  return tally(
    rows,
    (row) => row[1] === winnerOf(before(row)!),
    (row) => before(row) !== undefined,
  )
}

/** How often the teams changed sides after blue lost, and after it won. */
export function sideChanges(rows: readonly SelectionRow[]): { lost: Count; won: Count } {
  const before = beforeOf(rows)
  const result = { lost: [0, 0] as Count, won: [0, 0] as Count }
  for (const row of rows) {
    const last = before(row)
    if (!last) continue
    const count = result[last[4] ? 'won' : 'lost']
    count[1]++
    if (last[1] !== row[1]) count[0]++
  }
  return result
}

const isBlue = (row: SelectionRow, team: number) => row[1] === team
const isFirst = (row: SelectionRow, team: number) => holderOf(row, 'order') === team
type Place = (row: SelectionRow, team: number) => boolean
const not =
  (place: Place): Place =>
  (row, team) =>
    !place(row, team)
const and =
  (...places: Place[]): Place =>
  (row, team) =>
    places.every((place) => place(row, team))
const isGame1: Place = (row) => row[3] === 1

const PLACES = {
  blue: isBlue,
  red: not(isBlue),
  first: isFirst,
  second: not(isFirst),
  'blue-first': and(isBlue, isFirst),
  'blue-second': and(isBlue, not(isFirst)),
  'red-first': and(not(isBlue), isFirst),
  'red-second': and(not(isBlue), not(isFirst)),
  'game1-blue': and(isGame1, isBlue),
  'game1-red': and(isGame1, not(isBlue)),
  'game1-first': and(isGame1, isFirst),
  'game1-second': and(isGame1, not(isFirst)),
} satisfies Record<string, Place>

export type PlaceId = keyof typeof PLACES

export interface TeamPlace {
  won: Tally
  /** The same place in the games this team did not play. */
  league: Count
}

export interface TeamSelection {
  games: number
  places: Record<PlaceId, TeamPlace>
  edge: Record<Choice, Edge>
}

/** One team against itself: rates whose intervals do not touch, and the same way in Game 1. */
function ownEdge(having: Count, other: Count, firstHaving: Count, firstOther: Count): Edge {
  if (Math.min(firstHaving[1], firstOther[1]) < EDGE_GAMES) return 0
  const side = rateOf(having) > rateOf(other) ? 1 : -1
  const [low, high] = side > 0 ? [other, having] : [having, other]
  if (wilson(low)[1] >= wilson(high)[0]) return 0
  return (rateOf(firstHaving) - rateOf(firstOther)) * side > 0 ? side : 0
}

/** Where a team played, what it won there, and the league in the same place. */
export function teamSelection(rows: readonly SelectionRow[], team: number): TeamSelection {
  const plays = (row: SelectionRow) => row[1] === team || row[2] === team
  const others = rows.filter((row) => !plays(row))
  const places = Object.fromEntries(
    Object.entries(PLACES).map(([id, place]): [string, TeamPlace] => {
      const league: Count = [0, 0]
      for (const row of others) {
        for (const one of [row[1], row[2]]) {
          if (!place(row, one)) continue
          league[1]++
          if (winnerOf(row) === one) league[0]++
        }
      }
      const won = tally(rows, (row) => winnerOf(row) === team, (row) => plays(row) && place(row, team))
      return [id, { won, league }]
    }),
  ) as TeamSelection['places']
  const count = (id: PlaceId) => countTally(places[id].won)
  return {
    games: rows.filter(plays).length,
    places,
    edge: {
      side: ownEdge(count('blue'), count('red'), count('game1-blue'), count('game1-red')),
      order: ownEdge(count('first'), count('second'), count('game1-first'), count('game1-second')),
    },
  }
}

/** What a team can end up with that also depends on the game before. */
export type Assigned = 'blue' | 'red' | 'first' | 'second'

export interface ByResult {
  team: Count
  /** Both teams of every game that this one did not play. */
  league: Count
}

/** How often a team had a place in Game 1, after winning a game and after losing one. */
export function afterResult(
  rows: readonly SelectionRow[],
  team: number,
  place: Assigned,
): Record<'first' | 'won' | 'lost', ByResult> {
  const before = beforeOf(rows)
  const none = (): ByResult => ({ team: [0, 0], league: [0, 0] })
  const result = { first: none(), won: none(), lost: none() }
  for (const row of rows) {
    const last = before(row)
    if (!last && row[3] !== 1) continue
    const playing = [row[1], row[2]]
    const own = playing.includes(team)
    for (const one of own ? [team] : playing) {
      const situation = result[!last ? 'first' : winnerOf(last) === one ? 'won' : 'lost']
      const count = situation[own ? 'team' : 'league']
      count[1]++
      if (PLACES[place](row, one)) count[0]++
    }
  }
  return result
}

/**
 * Whether a place goes with the result of the game before: enough games after a win and after a loss, and
 * far enough apart. The sizes are the ones that already say that a pattern changed between two halves.
 */
export function goesWithResult(
  { won: { team: won }, lost: { team: lost } }: Pick<ReturnType<typeof afterResult>, 'won' | 'lost'>,
  { changeGames, changePoints }: Pick<Scout['rule'], 'changeGames' | 'changePoints'>,
): boolean {
  if (Math.min(won[1], lost[1]) < changeGames) return false
  return 100 * Math.abs(won[0] * lost[1] - lost[0] * won[1]) >= changePoints * won[1] * lost[1]
}

/** After each game, whether the other team had the first pick in the next one. */
export function firstPickChanged(rows: readonly SelectionRow[]): Tally {
  const before = beforeOf(rows)
  return tally(
    rows,
    (row) => holderOf(row, 'order') !== holderOf(before(row)!, 'order'),
    (row) => before(row) !== undefined,
  )
}

/** After each game, whether the team that lost it had the first pick in the next one. */
export function loserPickedFirst(rows: readonly SelectionRow[]): Tally {
  const before = beforeOf(rows)
  return tally(
    rows,
    (row) => holderOf(row, 'order') !== winnerOf(before(row)!),
    (row) => before(row) !== undefined,
  )
}
