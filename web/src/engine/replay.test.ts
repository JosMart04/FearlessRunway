import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { exampleReplays } from '../data/example-replay.ts'
import { idOf } from '../data/example.ts'
import type { Replay, Replays } from '../data/replay.ts'
import { TURNS, turnSide } from './draft.ts'
import { conflicts, countPlaced } from './editing.ts'
import {
  branchAt,
  endOf,
  isEnd,
  LAST_TURN,
  lengthOf,
  lineupsOfReplay,
  next,
  pause,
  previous,
  recapOf,
  sameMoment,
  seriesAt,
  START,
  tally,
  turnToTry,
  type Moment,
} from './replay.ts'
import { runway } from './runway.ts'

const [final, short] = exampleReplays.series as [Replay, Replay]

describe('the moments of a replay', () => {
  it('go through every turn of every game, forwards and back', () => {
    const all: Moment[] = [START]
    for (let at = next(final, START); at; at = next(final, at)) all.push(at)
    // An empty board and 20 turns in each of the four games.
    expect(all).toHaveLength(4 * (LAST_TURN + 1))
    expect(all.at(-1)).toEqual(endOf(final))
    expect(isEnd(final, all.at(-1)!)).toBe(true)
    const back: Moment[] = [endOf(final)]
    for (let at = previous(back[0]!); at; at = previous(at)) back.push(at)
    expect(back.toReversed()).toEqual(all)
    expect(sameMoment(back.at(-1)!, START)).toBe(true)
  })

  it('leave 0.6 seconds to read each pick at normal speed', () => {
    const turnOf = (kind: 'pick' | 'ban') => TURNS.findIndex((turn) => turn.kind === kind) + 1
    expect(pause({ game: 0, turns: turnOf('pick') }, 1)).toBe(600)
    expect(pause({ game: 0, turns: turnOf('pick') }, 2)).toBe(300)
    expect(pause({ game: 0, turns: turnOf('ban') }, 1)).toBeLessThan(600)
  })

  it('show a whole series of five games in about 20 seconds at double speed', () => {
    const five = { ...final, games: [...final.games, final.games[0]!] }
    expect(lengthOf(five, 2) / 1000).toBeGreaterThan(18)
    expect(lengthOf(five, 2) / 1000).toBeLessThan(22)
    expect(lengthOf(five, 1)).toBe(2 * lengthOf(five, 2))
    expect(lengthOf(five, 0.5)).toBe(4 * lengthOf(five, 2))
  })
})

describe('the board at a moment', () => {
  it('has only the turns that had happened', () => {
    const series = seriesAt(final, { game: 1, turns: 7 })
    expect(countPlaced(series.games)).toEqual({ pick: 11, ban: 16 })
    expect(series.games[1]!.slots.findIndex((slot) => slot === null)).toBe(7)
    expect(countPlaced(series.games.slice(2))).toEqual({ pick: 0, ban: 0 })
    expect(conflicts(seriesAt(final, endOf(final)))).toEqual([])
  })

  it('counts the runway like a series of the coach', () => {
    const mid = lineupsOfReplay(final).us.starters[2]!
    const at = (moment: Moment) => runway(seriesAt(final, moment), moment.game, 'us', mid)
    expect(at(START)).toMatchObject({ left: 5, picked: null })
    // Game 1 took Orianna and Azir from this pool.
    expect(at({ game: 1, turns: 0 }).left).toBe(3)
  })
})

describe('trying another pick', () => {
  it('is about the last pick on the board, or the first one to come', () => {
    expect(turnToTry({ game: 0, turns: 20 })).toBe(19)
    // Turns 13 to 16 are bans: the last pick was turn 12.
    expect(turnToTry({ game: 0, turns: 15 })).toBe(11)
    expect(turnToTry({ game: 0, turns: 3 })).toBe(6)
  })

  it('keeps what came before that turn and nothing of what came later', () => {
    const series = branchAt(final, 1, 9)
    expect(series.games).toHaveLength(5)
    expect(countPlaced(series.games.slice(0, 1))).toEqual({ pick: 10, ban: 10 })
    expect(series.games[1]!.slots.map((slot) => slot !== null)).toEqual(TURNS.map((_, turn) => turn < 9))
    expect(countPlaced(series.games.slice(2))).toEqual({ pick: 0, ban: 0 })
    // Who picked first is known up to that game, and only assumed after it.
    expect(series.games.map((game) => game.firstPickAssumed)).toEqual([false, false, true, true, true])
    expect(branchAt(short, 1, 9).games).toHaveLength(3)
  })

  it('brings everything before that turn, also what had not been shown yet', () => {
    // The screen says "just before" that pick, whatever moment of the replay it was opened from.
    const slot = turnToTry({ game: 0, turns: 0 })
    expect(countPlaced(branchAt(final, 0, slot).games)).toEqual({ pick: 0, ban: 6 })
    expect(countPlaced(branchAt(final, 1, turnToTry({ game: 1, turns: 3 })).games)).toEqual({ pick: 10, ban: 16 })
  })
})

describe('the recap', () => {
  const [us, them] = recapOf(final)

  it('says how many were left before each game, and whether the pick was one', () => {
    const mid = us!.players[2]!
    expect(mid.runway.starter.player).toBe('Ternby')
    expect(mid.picks).toEqual([
      { championId: idOf('Orianna'), before: 5, comfort: true },
      { championId: idOf('Syndra'), before: 3, comfort: true },
      { championId: idOf('Ahri'), before: 2, comfort: true },
      { championId: idOf('LeBlanc'), before: 1, comfort: false },
    ])
  })

  it('adds the comfort picks of each team, whoever won', () => {
    expect(us!.comfort).toEqual([5, 5, 5, 4])
    expect(them!.comfort).toEqual([5, 5, 4, 4])
    expect(recapOf(short).map(({ comfort }) => comfort)).toEqual([[5, 5], [5, 5]])
  })

  it('ends with the same number as the count during the game', () => {
    expect(tally(final, { game: 3, turns: LAST_TURN }, 'us')).toEqual({ comfort: 4, picks: 5 })
    expect(tally(final, { game: 3, turns: 6 }, 'us')).toEqual({ comfort: 0, picks: 0 })
  })
})

/** The published file and the reference table, both local only: git ignores them. */
const FILE = new URL('../../../derived/web/replay.json', import.meta.url)
const PLANNER = new URL('../../../derived/web/planner.json', import.meta.url)
const TABLE = new URL('../../../tests/local/replay_3000378.json', import.meta.url)
const read = (file: URL) => JSON.parse(readFileSync(file, 'utf-8'))

describe.skipIf(!existsSync(FILE))('the real series', () => {
  const replays = (existsSync(FILE) ? read(FILE) : { series: [] }) as Replays

  it.skipIf(!existsSync(TABLE))('of Cloud9 against LYON gives exactly the reference table', () => {
    const names = new Map<string, string>(
      read(PLANNER).champions.map(({ id, name }: { id: string; name: string }) => [id, name]),
    )
    const replay = replays.series.find(({ day }) => day === '2026-10-03')!
    const table = Object.fromEntries(
      recapOf(replay)
        .flatMap(({ players }) => players)
        .map(({ runway, picks }) => [
          runway.starter.player,
          picks.map(({ before, comfort, championId }) => [before, comfort, names.get(championId)]),
        ]),
    )
    expect(table).toEqual(read(TABLE))
  })

  it.each(replays.series.map((replay) => [replay.day, replay] as const))(
    '%s breaks no rule of the draft',
    (_, replay) => {
      const whole = seriesAt(replay, endOf(replay))
      expect(conflicts(whole)).toEqual([])
      expect(countPlaced(whole.games)).toEqual({
        pick: 10 * replay.games.length,
        ban: 10 * replay.games.length,
      })
      for (const { firstPick, slots } of whole.games) {
        const seats = slots.flatMap((slot, turn) =>
          slot?.role ? [`${turnSide(turn, firstPick)} ${slot.role}`] : [],
        )
        expect(new Set(seats).size).toBe(10)
      }
    },
  )
})
