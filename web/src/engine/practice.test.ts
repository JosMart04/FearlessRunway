/** The rule of the list, on invented champions. Each letter is one. */
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Planner } from '../data/planner.ts'
import { applyNotes, type Note } from './crew.ts'
import { exampleSeries } from './example.ts'
import { lineups, play, starter } from './fixtures.ts'
import { MINIMUM_PICKS, openGames, practiceOf, reasonOf, type Candidate, type PracticeList } from './practice.ts'
import { createSeries, type Series } from './series.ts'
import { ROLES, type Lineups, type RecordLight, type Role, type Starter } from './types.ts'

/** Picks as mid of each champion. Together they are 100. */
const MID = { A: 30, B: 20, C: 12, D: 11, E: 10, F: 9, G: 8 }
const picked = (times: Record<string, number>, role: Role = 'mid') =>
  Object.entries(times).map(([id, count]) => ({ id, name: id, picks: ROLES.map((one) => (one === role ? count : 0)) }))
const champions = picked(MID)
const ids = (some: Candidate[]) => some.map(({ championId }) => championId).join('')
const note = (championId: string, change: Note['change']): Note => ({ championId, change, marked: false })
const write = (who: Starter, ...notes: Note[]) => applyNotes(who as Starter<RecordLight>, notes)

const listOf = (teams: Lineups, series: Series = createSeries(), some = champions, role: Role = 'mid') =>
  practiceOf({ series, lineups: teams, champions: some, side: 'us', role })!
const all = ({ shown, more }: PracticeList) => ids([...shown, ...more])

describe('who is a candidate', () => {
  it('has ten picks in the role and is not in the pool', () => {
    expect(MINIMUM_PICKS).toBe(10)
    const list = listOf(lineups({ mid: 'BX' }, { mid: 'YZ' }))
    expect(all(list)).toBe('ACDE')
    expect(list.total).toBe(100)
    expect(list.shown[0]).toMatchObject({ championId: 'A', picks: 30, rival: { has: false, games: null }, isMarked: false })
  })

  it('has them in that role: picks in another one count for nothing', () => {
    const some = [...champions, ...picked({ T: 50 }, 'top')]
    expect(all(listOf(lineups({ mid: 'X' }, { mid: 'Y' }), undefined, some))).toBe('ABCDE')
    expect(all(listOf(lineups({ mid: 'X' }, { mid: 'Y' }), undefined, some, 'top'))).toBe('T')
  })

  it('is not what the coach added or took out', () => {
    const mid = write(starter('mid', 'BX'), note('B', 'removed'), note('C', 'added'))
    expect(all(listOf(lineups({ mid }, { mid: 'Y' })))).toBe('ADE')
  })

  it('may be nobody, and there is no list where what pros pick is not known', () => {
    expect(listOf(lineups({ mid: 'ABCDE' }, { mid: 'Y' }))).toMatchObject({ shown: [], whyNot: null, marked: [], more: [] })
    const unknown = champions.map(({ id, name }) => ({ id, name }))
    expect(practiceOf({ series: createSeries(), lineups: lineups({}), champions: unknown, side: 'us', role: 'mid' })).toBeNull()
  })
})

describe('in which games it is still open', () => {
  const who = { side: 'us', role: 'mid' } as const

  it('is all of them without a plan, and of a series of three there are three', () => {
    expect(openGames(createSeries(), 'A', who)).toEqual({ open: [0, 1, 2, 3, 4], closings: [] })
    expect(openGames(createSeries('bo3'), 'A', who).open).toEqual([0, 1, 2])
  })

  it('ends in the game where somebody else picks it, and that game does not count', () => {
    const series = play([[3, 'them', 'pick', 'A', 'mid']])
    const { open, closings } = openGames(series, 'A', who)
    expect(open).toEqual([0, 1])
    expect(closings).toEqual([{ kind: 'pick', game: 2, side: 'them', role: 'mid' }])
    // One of our own takes it all the same.
    expect(openGames(play([[3, 'us', 'pick', 'A', 'top']]), 'A', who).open).toEqual([0, 1])
  })

  it('counts the game where the player picks it, and none after it', () => {
    expect(openGames(play([[3, 'us', 'pick', 'A', 'mid']]), 'A', who).open).toEqual([0, 1, 2])
  })

  it('loses only the game of each ban, whoever makes it', () => {
    const series = play([[2, 'them', 'ban', 'A'], [4, 'us', 'ban', 'A']])
    expect(openGames(series, 'A', who).open).toEqual([0, 2, 4])
  })

  it('says who picks it, and only without a pick who bans it first', () => {
    const banned = play([[2, 'them', 'ban', 'A'], [3, 'us', 'ban', 'A']])
    expect(reasonOf(openGames(banned, 'A', who))).toMatchObject({ kind: 'ban', game: 1, side: 'them' })
    const both = play([[2, 'them', 'ban', 'A'], [4, 'them', 'pick', 'A', 'top']])
    expect(reasonOf(openGames(both, 'A', who))).toMatchObject({ kind: 'pick', game: 3, side: 'them', role: 'top' })
    expect(reasonOf(openGames(createSeries(), 'A', who))).toBeNull()
  })
})

describe('the order', () => {
  it('goes by open games, then by the opponent, then by picks, then by name', () => {
    const some = picked({ A: 30, B: 20, C: 12, D: 12, E: 40 })
    const teams = lineups({ mid: 'X' }, { mid: 'AY' })
    // E is the most picked, and closed from Game 2. A is of the opponent. C and D are level.
    const series = play([[2, 'them', 'pick', 'E', 'top']])
    expect(all(listOf(teams, series, some))).toBe('BCDAE')
  })

  it.each<[string, Partial<Starter>, string]>([
    ['few games', { windowGames: 9 }, 'AY'],
    ['another role', { manualPool: true }, ''],
    ['no games', { recordedGames: 0, windowGames: 0 }, ''],
    ['no games in the year', { windowGames: 0 }, ''],
    ['nobody in the spot', { player: null, playerId: null, recordedGames: 0, windowGames: 0 }, ''],
  ])('leaves the opponent out with %s: nobody knows what they have', (_, rest, pool) => {
    const list = listOf(lineups({ mid: 'X' }, { mid: starter('mid', pool, rest) }))
    expect(all(list)).toBe('ABCDE')
    // What is in the little that is known is said all the same.
    expect(list.shown[0]!.rival).toEqual(pool ? { has: true, games: 2 } : { has: null, games: null })
    expect(list.shown[1]!.rival).toEqual({ has: null, games: null })
  })

  it('takes a list of the coach for the opponent, and not what the opponent has to practice', () => {
    const mid = write(starter('mid', 'Y'), note('A', 'added'), note('B', 'practice'))
    const list = listOf(lineups({ mid: 'X' }, { mid }))
    expect(all(list)).toBe('BCDEA')
    expect(list.shown.at(-1)!.rival).toEqual({ has: true, games: null })
  })
})

describe('what the coach marks to practice', () => {
  const some = picked({ A: 40, B: 30, C: 20, D: 18, E: 16, F: 14, G: 12 })
  const of = (...marks: string[]) =>
    listOf(lineups({ mid: write(starter('mid', 'X'), ...marks.map((id) => note(id, 'practice'))) }, { mid: 'Y' }), undefined, some)

  it('changes neither the list nor its order', () => {
    expect([of(), of('C'), of('A', 'E')].map(({ shown }) => ids(shown))).toEqual(Array(3).fill('ABCDE'))
    expect(of('C').shown.filter(({ isMarked }) => isMarked)).toHaveLength(1)
    expect(of('C').marked).toEqual([])
  })

  it('stays in sight when it is not among the first five, and leaves the rest', () => {
    const { marked, more, shown } = of('G')
    expect([ids(shown), ids(marked), ids(more)]).toEqual(['ABCDE', 'G', 'F'])
  })

  it('stays also when pros do not pick it enough, as in a plan of another day', () => {
    const mid = write(starter('mid', 'X'), note('Z', 'practice'))
    const rare = [...some, ...picked({ Z: 1 })]
    expect(ids(listOf(lineups({ mid }, { mid: 'Y' }), undefined, rare).marked)).toBe('Z')
  })
})

describe('why not the most picked one', () => {
  const some = picked({ A: 40, B: 30, C: 20, D: 18, E: 16, F: 14 })
  const teams = lineups({ mid: 'X' }, { mid: 'Y' })
  const why = (series: Series, who = teams, list = some) => listOf(who, series, list).whyNot?.championId ?? null

  it('is there when the plan takes it, and pros pick it more than the five', () => {
    expect(why(play([[3, 'them', 'pick', 'A', 'mid']]))).toBe('A')
    expect(why(play([[3, 'them', 'ban', 'A']]))).toBe('A')
  })

  it('is not there without a plan, or when others in view are picked more', () => {
    expect(why(createSeries())).toBeNull()
    expect(why(play([[1, 'them', 'pick', 'C', 'mid']]))).toBeNull()
  })

  it('is not there when it is as open as the last one in view: then the plan is not the reason', () => {
    const series = play([['A', 'top'], ['E', 'mid'], ['F', 'bot']].map(([id, role]) => [4, 'them', 'pick', id!, role as Role]))
    // Three closed from Game 4. A is also of the opponent, so it goes last: that is why it is out.
    const rival = lineups({ mid: 'X' }, { mid: 'AY' })
    const list = listOf(rival, series, some)
    expect([ids(list.shown), ids(list.more)]).toEqual(['BCDEF', 'A'])
    expect(list.whyNot).toBeNull()
  })

  it('is not there once the coach has marked it: it is already in sight', () => {
    const mid = write(starter('mid', 'X'), note('A', 'practice'))
    const list = listOf(lineups({ mid }, { mid: 'Y' }), play([[3, 'them', 'pick', 'A', 'mid']]), some)
    expect([list.whyNot, ids(list.marked)]).toEqual([null, 'A'])
  })
})

const REAL = new URL('../../../derived/web/planner.json', import.meta.url)
describe.skipIf(!existsSync(REAL))('Loki against LYON, with the example series', () => {
  const planner = existsSync(REAL) ? (JSON.parse(readFileSync(REAL, 'utf-8')) as Planner) : null!
  const nameOf = (id: string) => planner.champions.find((one) => one.id === id)!.name
  const teams = (): Lineups => ({ us: planner.teams[0]!, them: planner.teams[1]! })

  it('has Annie open in the five games, and Azir gone when Saint picks it in Game 3', () => {
    const series = exampleSeries(teams())
    const list = practiceOf({ series, lineups: teams(), champions: planner.champions, side: 'us', role: 'mid' })!
    expect(list.total).toBe(872)
    expect(list.shown.map(({ championId }) => nameOf(championId))).toEqual(['Annie', 'Galio', 'Twisted Fate', 'Hwei', 'Viktor'])
    expect(list.shown[0]).toMatchObject({ open: [0, 1, 2, 3, 4], picks: 43, rival: { has: false } })
    const azir = list.whyNot!
    expect([nameOf(azir.championId), azir.open, azir.picks, azir.rival]).toEqual(['Azir', [0, 1], 102, { has: true, games: 6 }])
    expect(reasonOf(azir)).toEqual({ kind: 'pick', game: 2, side: 'them', role: 'mid' })
    expect(list.more).toHaveLength(6)
  })

  it('has Azir among the five without a plan, and nothing to explain', () => {
    const list = practiceOf({ series: createSeries(), lineups: teams(), champions: planner.champions, side: 'us', role: 'mid' })!
    expect(list.shown.map(({ championId }) => nameOf(championId))).toEqual(['Annie', 'Galio', 'Twisted Fate', 'Hwei', 'Azir'])
    expect(list.whyNot).toBeNull()
  })
})
