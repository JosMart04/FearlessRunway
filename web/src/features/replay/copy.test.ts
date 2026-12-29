import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { exampleReplays } from '../../data/example-replay.ts'
import { examplePlanner } from '../../data/example.ts'
import type { Replay, Replays } from '../../data/replay.ts'
import { headline } from '../../engine/headline.ts'
import { LAST_TURN, lineupsOfReplay, next, recapOf, seriesAt, START, type Moment } from '../../engine/replay.ts'
import { headlineCopy } from '../runway/copy.ts'
import { coverageLine } from '../../ui/coverage.ts'
import { allRunways } from '../runway/wave.ts'
import {
  comfortBySlot,
  leaguesCopy,
  leagueSoFar,
  momentCopy,
  plannerOf,
  recapCopy,
  referenceCopy,
  winnerCopy,
} from './copy.ts'
import { laneKey, wavesAfter } from './waves.ts'

const [final, short] = exampleReplays.series as [Replay, Replay]
const names = new Map(examplePlanner.champions.map(({ id, name }) => [id, name]))
const nameOf = (id: string) => names.get(id) ?? '?'

/** Every sentence that a replay says, from its first ban to its last pick. */
function everything(replay: Replay): string[] {
  const lineups = lineupsOfReplay(replay)
  const planner = plannerOf(examplePlanner, replay)
  const said: string[] = []
  for (let at: Moment | null = START; at; at = next(replay, at)) {
    const series = seriesAt(replay, at)
    const views = allRunways(series, lineups)[at.game]!
    const title = headlineCopy(headline(series, lineups), lineups, planner, () => null, { nameBoth: true })
    said.push(
      title.title,
      title.detail,
      momentCopy(replay, at, (side, id) => views[side].find((view) => view.picked === id)!, nameOf),
    )
  }
  const recap = recapCopy(replay, recapOf(replay))
  return [
    ...said,
    recap.title,
    recap.detail,
    winnerCopy(replay),
    leaguesCopy(replay),
    referenceCopy(replay, exampleReplays.fiveGames, examplePlanner.coverage),
  ]
}

describe('what a replay says', () => {
  it('counts, and never explains a result', () => {
    const file = new URL('../../../../derived/web/replay.json', import.meta.url)
    const real = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf-8')) as Replays).series : []
    for (const replay of [final, short, ...real]) {
      const text = everything(replay).join('\n')
      expect(text).not.toMatch(/\bwhy\b|\blost\b|\bbecause\b|due to|cost them|thanks to|mistake|should have/i)
      expect(text).not.toMatch(/undefined|NaN|\bnull\b/)
    }
  })

  it('names both teams in the headline: neither of them is ours', () => {
    const titles = everything(final).filter((text) => /runway|short/.test(text))
    expect(titles.length).toBeGreaterThan(0)
    expect(titles.every((title) => /Harbor|Summit/.test(title))).toBe(true)
  })

  it('puts the result next to the count, with the sentence that keeps them apart', () => {
    expect(recapCopy(final, recapOf(final))).toEqual({
      title: 'From 10 of 10 comfort picks in Game 1 to 8 of 10 in Game 4.',
      detail:
        'Teams win without comfort picks and lose with them. These are counts, not the reason of a result.',
    })
    expect(recapCopy(short, recapOf(short)).title).toBe('10 of 10 comfort picks in Game 1, and 10 in Game 2.')
    expect(winnerCopy(final)).toBe('Harbor won the series 3-1.')
  })

  it('says that the reference uses all the data, with the days of the foot of the screen, and whether this series is in it', () => {
    const { fiveGames } = exampleReplays
    const { coverage } = examplePlanner
    expect(coverageLine(coverage)).toBe('Data to Dec 11, 2029:')
    expect(referenceCopy(final, fiveGames, coverage)).toBe(
      '10 series that reached Game 5 and had players with 40 or more games before: 80 picks in each game. It uses all the data, Feb 5, 2028 to Dec 11, 2029, not only what was known on Sep 15, 2029. This series is not one of them: it did not reach Game 5.',
    )
    expect(referenceCopy({ ...final, inFiveGames: true }, fiveGames, coverage)).toMatch(/This series is one of them\.$/)
    // It got there, and is out for another reason.
    const five = { ...final, games: [...final.games, final.games[0]!] }
    expect(five.games).toHaveLength(5)
    expect(referenceCopy(five, fiveGames, coverage)).toMatch(
      /This series is not one of them: nobody who played all five games had 40 or more games before\.$/,
    )
  })

  it('gives the league next to a count of five', () => {
    // 0, 20, 40, 50, 60, 70, 75, 160, 170 and 90 of the invented curve.
    expect(leagueSoFar(final.curve)).toBe('61% of 1,200')
  })
})

describe('the marks of the picks', () => {
  it('are there from the turn of each pick, and only for picks', () => {
    const at = { game: 3, turns: LAST_TURN }
    const views = allRunways(seriesAt(final, at), lineupsOfReplay(final))[3]!
    const marks = comfortBySlot(final, at, [...views.us, ...views.them])
    expect(marks.size).toBe(10)
    expect([...marks.values()].filter(Boolean)).toHaveLength(8)
    expect(comfortBySlot(final, { game: 3, turns: 6 }, []).size).toBe(0)
  })
})

describe('the wave of a turn', () => {
  const lineups = lineupsOfReplay(final)
  const at = (turns: number) => allRunways(seriesAt(final, { game: 0, turns }), lineups)

  it('starts in the lanes that changed, and leaves the others with theirs', () => {
    // Turn 7 is Vi for the jungle of Harbor, a light of both junglers.
    const first = wavesAfter(new Map(), 1, 0, at(6), at(7))
    expect([...first.keys()].toSorted()).toEqual([laneKey('them', 1), laneKey('us', 1)])
    const second = wavesAfter(first, 2, 0, at(7), at(8))
    expect(second.get(laneKey('us', 1))!.id).toBe(at(8)[0]!.us[1]!.left === at(7)[0]!.us[1]!.left ? 1 : 2)
    expect([...second.values()].some(({ id }) => id === 2)).toBe(true)
  })
})
