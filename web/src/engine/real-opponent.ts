import type { PlayedTurn, Replay } from '../data/replay.ts'
import { slotsOf, TURNS, turnSide } from './draft.ts'
import { pickOf, pickSlot, refusal, type GameDraft, type Series } from './series.ts'
import { otherSide, ROLES, type ActionKind, type Lineups, type Role, type Side } from './types.ts'

/**
 * What an opponent really did in one series, to put our players in front of it. The rule is in the methodology, and
 * it is one for every team: nothing here knows of a team by its name.
 */

/** With fewer games it is not worth putting anybody in front of it. */
const MINIMUM_GAMES = 4
/** Of its five players of that day, how many have to be in its lineup. */
const MINIMUM_PLAYERS = 3
/** Turns that have to agree to say that a plan comes from a real series. The invented example never gets there. */
const MINIMUM_TURNS = 3

/** A real series seen from our seat: that team is always "them", whichever side of the replay it was. */
export interface RealSeries {
  day: string
  /** Who it played that day. */
  against: string
  games: {
    firstPick: Side
    /** The 20 turns in order. Null for the ones of the other seat, which is ours now. */
    turns: (PlayedTurn | null)[]
  }[]
  /** Who played each role for that team, that day. */
  players: Record<Role, { id: string | null; name: string }>
}

const KINDS: ActionKind[] = ['ban', 'pick']

function seenFrom(replay: Replay, seat: 0 | 1): RealSeries {
  const side: Side = seat === 0 ? 'us' : 'them'
  return {
    day: replay.day,
    against: replay.teams[1 - seat]!.name,
    games: replay.games.map(({ firstPick, turns }) => ({
      firstPick: side === 'them' ? firstPick : otherSide(firstPick),
      turns: turns.map((turn, slot) => (turnSide(slot, firstPick) === side ? turn : null)),
    })),
    players: Object.fromEntries(
      ROLES.map((role) => {
        const one = replay.teams[seat]!.starters.find((starter) => starter.role === role)!
        return [role, { id: one.playerId, name: one.player! }]
      }),
    ) as RealSeries['players'],
  }
}

/**
 * The series of the opponent of a plan: its longest one, the latest of two as long. It is chosen first, and only
 * then left out if our own team is the one that it played: another one never takes its place.
 */
export function seriesOfOpponent(replays: readonly Replay[], teams: Record<Side, number>): RealSeries | null {
  const [found] = replays
    .flatMap((replay) =>
      ([0, 1] as const).flatMap((seat) => (replay.lineups[seat] === teams.them ? [{ replay, seat }] : [])),
    )
    .toSorted((a, b) => b.replay.games.length - a.replay.games.length || (a.replay.day < b.replay.day ? 1 : -1))
  if (!found || found.replay.lineups[1 - found.seat] === teams.us) return null
  return seenFrom(found.replay, found.seat)
}

/**
 * The same, only if it can fill a plan with the lineups of now: enough games, most of the players of that day still
 * there, and none of them with us. By ID, and a spot without one is nobody.
 */
export function seriesToLoad(
  replays: readonly Replay[],
  teams: Record<Side, number>,
  { us, them }: Lineups,
): RealSeries | null {
  const real = seriesOfOpponent(replays, teams)
  if (!real || real.games.length < MINIMUM_GAMES) return null
  const thatDay = Object.values(real.players).flatMap(({ id }) => id ?? [])
  const isIn = (team: Lineups[Side], id: string) => team.starters.some(({ playerId }) => playerId === id)
  if (thatDay.filter((id) => isIn(them, id)).length < MINIMUM_PLAYERS) return null
  return thatDay.some((id) => isIn(us, id)) ? null : real
}

/**
 * What the opponent really did in the place of a turn: its third ban, or its second pick. By place and not by the
 * number of the turn, so changing who picks first moves nothing.
 */
export function realTurn(real: RealSeries, game: number, { firstPick }: GameDraft, slot: number): PlayedTurn | null {
  const played = real.games[game]
  if (!played || turnSide(slot, firstPick) !== 'them') return null
  const { kind } = TURNS[slot]!
  const place = slotsOf(kind, 'them', firstPick).indexOf(slot)
  return played.turns[slotsOf(kind, 'them', played.firstPick)[place]!] ?? null
}

/** Turns of the opponent in the games of a plan: the real ones, the filled ones, and the ones that are both. */
export function agreement({ games }: Series, real: RealSeries): { same: number; filled: number; total: number } {
  const count = { same: 0, filled: 0, total: 0 }
  games.forEach((draft, game) => {
    for (const slot of KINDS.flatMap((kind) => slotsOf(kind, 'them', draft.firstPick))) {
      const played = realTurn(real, game, draft, slot)
      const placed = draft.slots[slot]
      if (played) count.total++
      if (!placed) continue
      count.filled++
      if (played?.[0] === placed.championId) count.same++
    }
  })
  return count
}

/**
 * Whether a plan comes from that series: by its turns, and never by the lineups, which the coach can have changed
 * since. What was emptied says nothing, so only what the opponent still does is asked.
 */
export function comesFrom(series: Series, real: RealSeries): boolean {
  const { same, filled } = agreement(series, real)
  return same >= MINIMUM_TURNS && same > filled / 2
}

/** Where the opponent of a plan comes from. Unknown: from a real series that nobody can look at now. */
export type Origin = RealSeries | 'unknown' | null

/** A pick of a plan and whose it is. The two are different people when it was made by somebody else that day. */
export interface Picker {
  /** Null when it was not the player who is in that spot now, or when nobody is: then only the role can be said. */
  player: string | null
  /** Who really made it. */
  thatDay: string | null
}

/**
 * Who makes a pick, the only place that decides it. A pool is of the player of now, and a pick of the real series is
 * of whoever made it. As soon as the coach changes it, it is of the player of now again.
 */
export function pickerOf(
  origin: Origin,
  series: Series,
  lineups: Lineups,
  { game, side, role }: { game: number; side: Side; role: Role },
): Picker {
  const { player, playerId } = lineups[side].starters.find((starter) => starter.role === role)!
  if (side === 'us' || origin === null) return { player, thatDay: null }
  if (origin === 'unknown') return { player: null, thatDay: null }
  const draft = series.games[game]!
  const slot = pickSlot(draft, side, role)
  const played = slot === null ? null : realTurn(origin, game, draft, slot)
  const isReal = played !== null && played[0] === draft.slots[slot!]!.championId && played[1] === role
  const { id, name } = origin.players[role]
  return isReal && (id === null || id !== playerId) ? { player: null, thatDay: name } : { player, thatDay: null }
}

/** What keeps the opponent from doing what it did, with the plan that is on the screen. */
export interface Lost {
  kind: ActionKind
  championId: string
  /** Who has that champion: where, and how. */
  taken: { kind: ActionKind; game: number; slot: number; side: Side; role: Role | null }
}

/**
 * Why a turn of the opponent is empty. Null when it is an empty turn like any other: nothing was there, or what was
 * there would fit now.
 */
export function lostTurn(origin: Origin, series: Series, game: number, slot: number): Lost | null {
  if (origin === null || origin === 'unknown') return null
  const draft = series.games[game]!
  const played = draft.slots[slot] ? null : realTurn(origin, game, draft, slot)
  if (!played) return null
  const [championId, role] = played
  const reason = refusal(series, game, slot, { championId, role })
  const at =
    reason === 'played-earlier'
      ? pickOf(series, game - 1, championId)
      : reason === 'already-in-draft'
        ? { game, slot: draft.slots.findIndex((placed) => placed?.championId === championId) }
        : null
  if (!at) return null
  const there = series.games[at.game]!
  return {
    kind: TURNS[slot]!.kind,
    championId,
    taken: {
      ...at,
      kind: TURNS[at.slot]!.kind,
      side: turnSide(at.slot, there.firstPick),
      role: there.slots[at.slot]!.role,
    },
  }
}

export const hasBans = ({ games }: Series, side: Side): boolean =>
  games.some(({ firstPick, slots }) => slotsOf('ban', side, firstPick).some((slot) => slots[slot]))

/** The opponent bans in this plan and we do not: what a real series leaves for us to decide. */
export const onlyTheyBan = (series: Series): boolean => hasBans(series, 'them') && !hasBans(series, 'us')
