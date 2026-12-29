import type { ProPicks } from './decision.ts'
import { TURNS, turnSide } from './draft.ts'
import { recordOf, starterOf } from './runway.ts'
import type { Series } from './series.ts'
import { otherSide, ROLES, type Lineups, type Role, type Side, type Starter } from './types.ts'

/**
 * Which champions a player could practice, by the rule that `ingest/practice.py` fixed before measuring anything.
 * It counts and orders: it has no score, and says nothing of who suits a champion or wins with it.
 */

/** Picks of the pros in the role, in the last 365 days, for a champion to be in the list. */
export const MINIMUM_PICKS = 10
/** In view. The rest wait folded, in the same order. */
export const SHOWN = 5

interface Champion extends ProPicks {
  id: string
  name: string
}

/** Every pick of the pros in one role. */
export const picksIn = (champions: readonly ProPicks[], role: Role): number =>
  champions.reduce((sum, { picks }) => sum + (picks?.[ROLES.indexOf(role)] ?? 0), 0)

/** Who takes a champion out of the plan, and in which game. A pick has the role that plays it. */
export interface Closing {
  kind: 'pick' | 'ban'
  game: number
  side: Side
  role: Role | null
}

/**
 * In which games of the plan a champion is still open for a player, and what closes the others. A pick closes
 * the games after it too, and a ban only its own. The pick of the player closes only the ones after it.
 */
export function openGames(
  { games }: Series,
  championId: string,
  who: { side: Side; role: Role },
): { open: number[]; closings: Closing[] } {
  const open: number[] = []
  const closings: Closing[] = []
  for (const [game, { firstPick, slots }] of games.entries()) {
    const slot = slots.findIndex((placement) => placement?.championId === championId)
    if (slot < 0) {
      open.push(game)
      continue
    }
    const closing: Closing = { kind: TURNS[slot]!.kind, game, side: turnSide(slot, firstPick), role: slots[slot]!.role }
    closings.push(closing)
    if (closing.kind === 'ban') continue
    if (closing.side === who.side && closing.role === who.role) open.push(game)
    // Fearless: whatever the plan does with it later no longer holds.
    break
  }
  return { open, closings }
}

/** What the direct opponent has to say of a champion. */
export interface Rival {
  /** Without enough games in the role nobody knows if it is a comfort pick, unless the coach wrote it. */
  has: boolean | null
  /** Null when it is not a comfort pick, or only the coach says so. */
  games: number | null
}

export function rivalOf(rival: Starter, championId: string): Rival {
  const light = rival.lights.find((one) => one.championId === championId && !one.practice)
  if (light) return { has: true, games: light.games }
  return { has: recordOf(rival) === 'known' ? false : null, games: null }
}

export interface Candidate {
  championId: string
  open: number[]
  closings: Closing[]
  rival: Rival
  /** Picks of the pros in the role. */
  picks: number
  /** The coach marked it to practice. */
  isMarked: boolean
}

export interface PracticeList {
  /** Every pick of the pros in the role: what each count is out of. */
  total: number
  shown: Candidate[]
  /** The most picked one that is not in view, when the plan is what keeps it out. */
  whyNot: Candidate | null
  /** Marked by the coach and not among the ones shown. */
  marked: Candidate[]
  more: Candidate[]
}

interface Source {
  series: Series
  lineups: Lineups
  champions: readonly Champion[]
  side: Side
  role: Role
}

/** The list of one player. Null where nothing of what pros pick may be known, as in a replay. */
export function practiceOf({ series, lineups, champions, side, role }: Source): PracticeList | null {
  const total = picksIn(champions, role)
  if (total === 0) return null
  const starter = starterOf(lineups, side, role)
  const rival = starterOf(lineups, otherSide(side), role)
  const isKnown = recordOf(rival) === 'known'
  const names = new Map(champions.map(({ id, name }) => [id, name]))
  const marks = new Set(starter.lights.filter((light) => light.practice).map((light) => light.championId))
  /** What the coach marks to practice stays in the list: it is not in the pool for being there. */
  const pool = new Set(
    [...starter.lights.filter((light) => !light.practice), ...(starter.removed ?? [])].map((light) => light.championId),
  )
  const candidateOf = ({ id, picks }: Champion): Candidate => ({
    championId: id,
    ...openGames(series, id, { side, role }),
    rival: rivalOf(rival, id),
    picks: picks?.[ROLES.indexOf(role)] ?? 0,
    isMarked: marks.has(id),
  })
  const isTheirs = ({ rival: { has } }: Candidate) => Number(isKnown && has === true)
  const compare = (a: Candidate, b: Candidate) =>
    b.open.length - a.open.length ||
    isTheirs(a) - isTheirs(b) ||
    b.picks - a.picks ||
    (names.get(a.championId)! < names.get(b.championId)! ? -1 : 1)

  const list = champions
    .filter(({ id }) => !pool.has(id))
    .map(candidateOf)
    .filter(({ picks }) => picks >= MINIMUM_PICKS)
    .toSorted(compare)
  const shown = list.slice(0, SHOWN)
  const rest = list.slice(SHOWN)
  const inView = new Set(shown.map(({ championId }) => championId))
  const marked = champions
    .filter(({ id }) => marks.has(id) && !inView.has(id))
    .map(candidateOf)
    .toSorted(compare)
  return {
    total,
    shown,
    whyNot: whyNotOf(shown, rest, series.games.length),
    marked,
    more: rest.filter(({ isMarked }) => !isMarked),
  }
}

/**
 * The one that somebody would miss: picked more than every one in view, and kept out by the plan. Not when it is as
 * open as the last one in view, because then it is out for being a comfort pick of the opponent.
 */
export function whyNotOf(shown: Candidate[], rest: Candidate[], games: number): Candidate | null {
  const [most] = rest.toSorted((a, b) => b.picks - a.picks)
  if (!most || most.isMarked) return null
  const isMissed = shown.every(({ picks }) => most.picks > picks)
  const last = shown.at(-1)!
  return isMissed && most.open.length < games && most.open.length < last.open.length ? most : null
}

/** What keeps a champion out: who picks it or, when nobody does, who bans it first. */
export const reasonOf = ({ closings }: Pick<Candidate, 'closings'>): Closing | null =>
  closings.find(({ kind }) => kind === 'pick') ?? closings[0] ?? null
