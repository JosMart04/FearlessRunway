import { TURNS, turnSide } from './draft.ts'
import { recordOf, runway, starterOf, takenAtTurn, type Level, type Runway } from './runway.ts'
import { playedBefore, type Series } from './series.ts'
import type { Light, Lineups, Role, Side, Starter } from './types.ts'
import type { Unlit } from './unlit.ts'

/**
 * The five games of one role at once: a column for each champion of either player, and what happens to it in each
 * game. The number of a row is the one of the runway, and its lit lamps are the champions that it counts.
 */

/** What happens to a champion in a game. */
export type Cell = {
  /** Lit: it is an option of the player whose column it is, at the turn of that player in this game. */
  counts: boolean
} & (
  | { kind: 'open' }
  /** The player of the column picks it. */
  | { kind: 'own' }
  /** Somebody else picks it, or a team bans it. */
  | { kind: 'taken'; side: Side; role: Role }
  | { kind: 'banned'; side: Side }
  /** Played in an earlier game. */
  | { kind: 'gone'; game: number }
)

/** Whether a champion is open for a role in a game, at its own turn. The only definition of it. */
export const isOpenAtTurn = (series: Series, game: number, { side, role }: { side: Side; role: Role }, championId: string) =>
  !takenAtTurn(series, game, side, role).has(championId)

/** The games of a plan where a champion counts, or would, for a role. */
export const gamesOpen = (series: Series, who: { side: Side; role: Role }, championId: string): number[] =>
  series.games.flatMap((_, game) => (isOpenAtTurn(series, game, who, championId) ? [game] : []))

export function cellsOf(series: Series, who: { side: Side; role: Role }, championId: string, isInPool: boolean): Cell[] {
  return series.games.map(({ firstPick, slots }, game): Cell => {
    const counts = isInPool && isOpenAtTurn(series, game, who, championId)
    const earlier = playedBefore(series, game).get(championId)
    if (earlier !== undefined) return { kind: 'gone', game: earlier, counts }
    const slot = slots.findIndex((placed) => placed?.championId === championId)
    if (slot < 0) return { kind: 'open', counts }
    const side = turnSide(slot, firstPick)
    if (TURNS[slot]!.kind === 'ban') return { kind: 'banned', side, counts }
    const role = slots[slot]!.role!
    return side === who.side && role === who.role ? { kind: 'own', counts } : { kind: 'taken', side, role, counts }
  })
}

export type Answer = 'added' | 'practice' | null

export interface Column {
  championId: string
  /** Whose lamps they are. */
  side: Side
  cells: Cell[]
  /** Games of each player in the year. Null when it is not a comfort pick of theirs. */
  games: Record<Side, number | null>
  /** Only with an unlit one, or with what the coach added: what they said of it. */
  answer: Answer
  unlit: Unlit | null
}

export interface Row {
  game: number
  runway: Runway
  /** How many of its options are unlit champions that the staff turned on. */
  answered: number
  /** What each player picks here from outside every column. */
  outside: Record<Side, string | null>
}

export interface OneRole {
  /** In the order that they are drawn. A champion is in one of them and no more. */
  groups: Record<GroupId, Column[]>
  rows: Row[]
  /** Comfort picks of our player on record, and how many of them are of the opponent too. Null if either is not known. */
  shared: { ours: number; both: number } | null
}

export const GROUPS = ['them', 'both', 'us', 'yours', 'unlit'] as const
/** Comfort picks of the opponent, of both and of ours; what is there only because the coach says so; and the unlit. */
export type GroupId = (typeof GROUPS)[number]

interface Source {
  series: Series
  lineups: Lineups
  role: Role
  unlit: readonly Unlit[]
  nameOf: (championId: string) => string
  /** Whose games decide the order of the columns: with nothing planned, the series that is about to be loaded. */
  orderBy?: Series
}

const isComfort = (light: Light) => !light.added
const answerOf = (light: Light | undefined): Answer => (light?.added ? (light.practice ? 'practice' : 'added') : null)

export function oneRole({ series, lineups, role, unlit, nameOf, orderBy = series }: Source): OneRole {
  const ours = starterOf(lineups, 'us', role)
  const theirs = starterOf(lineups, 'them', role)
  const mine = new Map(ours.lights.map((light) => [light.championId, light]))
  const rival = new Map(theirs.lights.map((light) => [light.championId, light]))
  const old = new Map(unlit.map((one) => [one.championId, one]))

  const column = (championId: string, side: Side): Column => ({
    championId,
    side,
    cells: cellsOf(series, { side, role }, championId, (side === 'us' ? mine : rival).has(championId)),
    games: { us: mine.get(championId)?.games ?? null, them: rival.get(championId)?.games ?? null },
    answer: answerOf(mine.get(championId)) ?? answerOf(rival.get(championId)),
    unlit: old.get(championId) ?? null,
  })
  /** The game that spends it for good, by the series that gives the order. After the last one if none does. */
  const spent = (championId: string) => {
    const cells = cellsOf(orderBy, { side: 'us', role }, championId, false)
    const game = cells.findIndex(({ kind }) => kind === 'own' || kind === 'taken')
    return game < 0 ? cells.length : game
  }
  const byName = (a: Column, b: Column) => (nameOf(a.championId) < nameOf(b.championId) ? -1 : 1)
  const firstOut = (a: Column, b: Column) =>
    spent(a.championId) - spent(b.championId) || (a.games.us ?? 0) - (b.games.us ?? 0) || byName(a, b)
  const lastOut = (a: Column, b: Column) =>
    spent(b.championId) - spent(a.championId) || (b.games.them ?? 0) - (a.games.them ?? 0) || byName(a, b)

  const comfort = (lights: Light[]) => lights.filter(isComfort).map(({ championId }) => championId)
  const [our, their] = [new Set(comfort(ours.lights)), new Set(comfort(theirs.lights))]
  const listed = (starter: Starter) => starter.lights.filter((light) => light.added).map(({ championId }) => championId)
  const yours = new Map<string, Side>([
    ...listed(theirs).filter((id) => !our.has(id)).map((id) => [id, 'them'] as const),
    ...listed(ours).filter((id) => !their.has(id)).map((id) => [id, 'us'] as const),
  ])
  const groups: OneRole['groups'] = {
    them: [...their].filter((id) => !our.has(id) && !old.has(id) && !mine.get(id)).map((id) => column(id, 'them')).toSorted(lastOut),
    both: [...our].filter((id) => their.has(id)).map((id) => column(id, 'us')).toSorted(firstOut),
    us: [...our].filter((id) => !their.has(id)).map((id) => column(id, 'us')).toSorted(firstOut),
    // Also one of the opponent that the coach wrote for our player: it counts for ours, and its lamps are ours.
    yours: [...yours, ...listed(ours).filter((id) => their.has(id)).map((id) => [id, 'us'] as const)]
      .filter(([id]) => !old.has(id))
      .map(([id, side]) => column(id, side)),
    unlit: unlit.map(({ championId }) => column(championId, 'us')),
  }

  const drawn = new Set(GROUPS.flatMap((id) => groups[id].map(({ championId }) => championId)))
  const rows = series.games.map((_, game): Row => {
    const view = runway(series, game, 'us', ours)
    const outside = (picked: string | null) => (picked !== null && !drawn.has(picked) ? picked : null)
    return {
      game,
      runway: view,
      answered: groups.unlit.filter(({ answer, cells }) => answer !== null && cells[game]!.counts).length,
      outside: { us: outside(view.picked), them: outside(runway(series, game, 'them', theirs).picked) },
    }
  })
  const isKnown = recordOf(ours) === 'known' && recordOf(theirs) === 'known'
  const record = ({ lights, removed = [] }: Starter) => comfort([...lights, ...removed])
  const all = new Set(record(theirs))
  return {
    groups,
    rows,
    shared: isKnown ? { ours: record(ours).length, both: record(ours).filter((id) => all.has(id)).length } : null,
  }
}

/** One game where a champion changes the number of a player: without it, and with it. */
export interface Effect {
  game: number
  from: number
  to: number
  /** The alert that there is without it. */
  before: Level
}

/** What a champion adds to our player, or would, with everything else as it is. */
export function effectOf(series: Series, lineups: Lineups, role: Role, championId: string): Effect[] {
  const starter = starterOf(lineups, 'us', role)
  const without = { ...starter, lights: starter.lights.filter((light) => light.championId !== championId) }
  const light: Light = { championId, games: null, lastPlayed: null, added: true }
  const withIt = { ...without, lights: [...without.lights, light] }
  return series.games.flatMap((_, game) => {
    const [before, after] = [without, withIt].map((one) => runway(series, game, 'us', one))
    return before!.options === after!.options
      ? []
      : [{ game, from: before!.options, to: after!.options, before: before!.level }]
  })
}
