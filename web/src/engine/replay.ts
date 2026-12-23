import type { PlayedDraft, Replay } from '../data/replay.ts'
import { TURNS } from './draft.ts'
import { runway, teamRunways, type Runway } from './runway.ts'
import { createSeries, type GameDraft, type Placement, type Series } from './series.ts'
import { SIDES, type Lineups, type Side } from './types.ts'

/** A moment of a replay: how many turns of a game are on the board. */
export interface Moment {
  game: number
  /** From 0, before the first ban, to 20. */
  turns: number
}

export const LAST_TURN = TURNS.length

export const START: Moment = { game: 0, turns: 0 }

export const endOf = ({ games }: Replay): Moment => ({ game: games.length - 1, turns: LAST_TURN })

export const isEnd = (replay: Replay, { game, turns }: Moment) =>
  game === replay.games.length - 1 && turns === LAST_TURN

export const sameMoment = (a: Moment, b: Moment) => a.game === b.game && a.turns === b.turns

/** The next moment. After the last turn of a game comes the next one, still empty. */
export function next(replay: Replay, { game, turns }: Moment): Moment | null {
  if (turns < LAST_TURN) return { game, turns: turns + 1 }
  return game + 1 < replay.games.length ? { game: game + 1, turns: 0 } : null
}

export function previous({ game, turns }: Moment): Moment | null {
  if (turns > 0) return { game, turns: turns - 1 }
  return game > 0 ? { game: game - 1, turns: LAST_TURN } : null
}

export const SPEEDS = [0.5, 1, 2] as const
export type Speed = (typeof SPEEDS)[number]

/** Milliseconds at normal speed: enough to read each pick. Bans go by faster, one after another. */
const BAN = 170
const PICK = 600
/** The board of a finished game stays a moment longer. */
const GAME_OVER = 500

/** How long a moment stays on the screen before the next one. */
export function pause({ turns }: Moment, speed: Speed): number {
  if (turns === LAST_TURN) return (PICK + GAME_OVER) / speed
  // An empty board is as long as a pick: the numbers have just changed.
  return (turns === 0 || TURNS[turns - 1]!.kind === 'pick' ? PICK : BAN) / speed
}

/** From the first ban to the last pick of the series, in milliseconds. */
export function lengthOf(replay: Replay, speed: Speed): number {
  let total = 0
  for (let at: Moment | null = START; at && !isEnd(replay, at); at = next(replay, at)) {
    total += pause(at, speed)
  }
  return total
}

export const lineupsOfReplay = ({ teams: [us, them] }: Replay): Lineups => ({ us, them })

const toDraft = ({ firstPick, turns }: PlayedDraft, shown: number): GameDraft => ({
  firstPick,
  firstPickAssumed: false,
  slots: TURNS.map((_, slot): Placement | null => {
    const turn = slot < shown ? turns[slot] : undefined
    return turn ? { championId: turn[0], role: turn[1] } : null
  }),
})

/** The series as it was at a moment. What came later is not on the board. */
export const seriesAt = (replay: Replay, { game, turns }: Moment): Series => ({
  format: replay.format,
  games: replay.games.map((played, index) =>
    toDraft(played, index < game ? LAST_TURN : index === game ? turns : 0),
  ),
})

/** The turn to try again at a moment: the last pick on the board, or the first one still to come. */
export function turnToTry({ turns }: Moment): number {
  const made = TURNS.findLastIndex(({ kind }, slot) => kind === 'pick' && slot < turns)
  return made >= 0 ? made : TURNS.findIndex(({ kind }) => kind === 'pick')
}

/**
 * The series just before a turn, to go on from there by hand: everything of before is there, also what the
 * replay had not shown yet. What was played later has not happened:
 * the rest of that draft is empty, and so are the games that the format still allows.
 */
export function branchAt(replay: Replay, game: number, slot: number): Series {
  const before = seriesAt(replay, { game, turns: slot })
  const empty = createSeries(replay.format).games
  return {
    ...before,
    games: empty.map((later, index) => (index <= game ? before.games[index]! : later)),
  }
}

/** Whether what a role picked in a game was one of its comfort champions of that day. */
export const isComfort = ({ starter, picked }: Runway): boolean =>
  starter.lights.some((light) => light.championId === picked)

export interface RecapPick {
  championId: string
  /** Comfort champions left before the game, without its bans: what the reference counts. */
  before: number
  comfort: boolean
}

export interface RecapTeam {
  side: Side
  /** One row per starter, with one pick per game. */
  players: { runway: Runway; picks: RecapPick[] }[]
  /** Comfort picks of the five, per game. */
  comfort: number[]
}

/** The whole series in one table. It counts, and never says what a result comes from. */
export function recapOf(replay: Replay): RecapTeam[] {
  const lineups = lineupsOfReplay(replay)
  const whole = seriesAt(replay, endOf(replay))
  return SIDES.map((side) => {
    const players = lineups[side].starters.map((starter) => ({
      runway: runway(whole, 0, side, starter),
      picks: replay.games.map((_, game): RecapPick => {
        const view = runway(whole, game, side, starter)
        const start = runway(seriesAt(replay, { game, turns: 0 }), game, side, starter)
        return { championId: view.picked!, before: start.left, comfort: isComfort(view) }
      }),
    }))
    return {
      side,
      players,
      comfort: replay.games.map(
        (_, game) => players.filter(({ picks }) => picks[game]!.comfort).length,
      ),
    }
  })
}

/** Comfort picks so far in a game, out of the picks on the board. */
export function tally(replay: Replay, moment: Moment, side: Side): { comfort: number; picks: number } {
  const picked = teamRunways(seriesAt(replay, moment), moment.game, side, lineupsOfReplay(replay)).filter(
    (view) => view.picked !== null,
  )
  return { comfort: picked.filter(isComfort).length, picks: picked.length }
}
