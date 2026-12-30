/** What the list of champions to practice says. Champions and players are invented, each letter one. */
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { examplePlanner } from '../../data/example.ts'
import type { Planner } from '../../data/planner.ts'
import { applyNotes, type Note } from '../../engine/crew.ts'
import { exampleSeries } from '../../engine/example.ts'
import { lineups, play, starter } from '../../engine/fixtures.ts'
import { practiceOf, type Candidate } from '../../engine/practice.ts'
import { runway } from '../../engine/runway.ts'
import { createSeries, type Series } from '../../engine/series.ts'
import { ROLES, type Lineups, type RecordLight, type Role, type Starter } from '../../engine/types.ts'
import {
  alsoAskedCopy,
  emptyCopy,
  foldCopy,
  markedCopy,
  moreCopy,
  noneCopy,
  numberCopy,
  openCopy,
  ownCopy,
  ownNote,
  ownOf,
  playedBeforeCopy,
  prosShareCopy,
  rivalCopy,
  rivalUnknownCopy,
  ruleCopy,
  sheetPracticeCopy,
  whyNotCopy,
  withoutAsked,
} from './practice-copy.ts'

const same = (id: string) => id
const loki = starter('mid', 'ABCDEFG', { player: 'Loki', windowGames: 32 })
const saint = starter('mid', 'XY', { player: 'Saint' })
const frog = starter('top', '', { player: 'Frog', playerId: null, recordedGames: 0, windowGames: 0 })
const teams: Lineups = { us: { ...lineups({ mid: loki, top: frog }).us, name: 'Cloud9' }, them: { ...lineups({}, { mid: saint }).them, name: 'LYON' } }
const practice = (who: Starter, ...ids: string[]) =>
  applyNotes(who as Starter<RecordLight>, ids.map((championId): Note => ({ championId, change: 'practice', marked: false })))
const champions = Object.entries({ X: 102, P: 60, Q: 43, R: 30, S: 20, T: 15, U: 12 }).map(([id, picks]) => ({
  id,
  name: id,
  picks: ROLES.map((role) => (role === 'mid' ? picks : 0)),
}))
const listOf = (series: Series = createSeries(), who = teams) =>
  practiceOf({ series, lineups: who, champions, side: 'us', role: 'mid' })!
const one = (id: string, series?: Series): Candidate => {
  const { shown, more } = listOf(series)
  return [...shown, ...more].find(({ championId }) => championId === id)!
}
const saintPicks = play([[3, 'them', 'pick', 'X', 'mid']])

describe('one champion', () => {
  it('says in which games it is open, and who takes it from the others', () => {
    expect(openCopy(one('P'), 5, teams)).toBe('Open in all 5 games.')
    expect(openCopy(one('X', saintPicks), 5, teams)).toBe('Open in Games 1 and 2. Saint picks it in Game 3.')
    const bans = play([[2, 'them', 'ban', 'P'], [4, 'us', 'ban', 'P']])
    expect(openCopy(one('P', bans), 5, teams)).toBe(
      'Open in Games 1, 3 and 5. LYON bans it in Game 2. Cloud9 bans it in Game 4.',
    )
    const long = play([[5, 'them', 'pick', 'P', 'mid']])
    expect(openCopy(one('P', long), 5, teams)).toBe('Open in Games 1 to 4. Saint picks it in Game 5.')
    const first = play([[1, 'them', 'pick', 'P', 'mid']])
    expect(openCopy(one('P', first), 5, teams)).toBe('Not open in any game. Saint picks it in Game 1.')
    const own = play([[1, 'us', 'pick', 'P', 'mid']])
    expect(openCopy(one('P', own), 5, teams)).toBe('Open in Game 1. Loki picks it in Game 1.')
  })

  it('goes with its share of the picks of the role', () => {
    expect(prosShareCopy(one('Q'), 872)).toBe('Pros 5%, 43 picks.')
  })

  it('says if the direct opponent has it, with the games, and never a no that nobody can know', () => {
    expect(rivalCopy(one('X'), saint)).toBe("In Saint's pool: 2 games.")
    expect(rivalCopy(one('P'), saint)).toBe("Not in Saint's pool.")
    const listed = { ...one('P'), rival: { has: true, games: null } }
    expect(rivalCopy(listed, saint)).toBe("In Saint's pool: added by you.")
    expect(rivalCopy(listed, { ...saint, player: null })).toBe("In their Mid's pool: added by you.")
    expect(rivalCopy({ ...one('P'), rival: { has: null, games: null } }, saint)).toBeNull()
  })

  it('without games on it never says that the player has none at all', () => {
    expect(noneCopy(loki, true)).toBe('Loki: no games on it in this data.')
    expect(noneCopy(loki, false)).toBe('Loki: fewer than 2 games on it in this data in the last 365 days.')
  })

  it('has the games of the player, in the year of the comfort picks and before it', () => {
    const days = { referenceDate: '2027-01-23', windowDays: 365, coverage: { ...examplePlanner.coverage, days: ['2025-01-15', '2026-10-12'] as [string, string] } }
    const game = (day: string) => [day, 'LCS', 1] as [string, string, number]
    const own = (...played: string[]) => ownCopy(ownOf({ games: { P: played.map(game) }, isWhole: true }, 'P', days), loki, days)
    expect(own('2026-05-01', '2026-01-22', '2025-03-01')).toBe(
      'Loki: 3 games in this data, 1 since Jan 23, 2026.',
    )
    // The first day of that year is in it.
    expect(own('2026-01-23')).toBe('Loki: 1 game in this data, on Jan 23, 2026.')
    // Never how long ago: a league that is not here can have a later one.
    expect(own('2025-08-02', '2025-03-01')).toBe('Loki: 2 games in this data, the last on Aug 2, 2025.')
    expect(own('2026-01-19', '2025-03-01')).toBe('Loki: 2 games in this data, the last on Jan 19, 2026.')
    expect(own('2025-03-01')).toBe('Loki: 1 game in this data, on Mar 1, 2025.')
    expect(own()).toBeNull()
    const impact = starter('support', '', { player: 'Impact', manualPool: true, recordedRole: 'top' })
    expect(ownCopy({ year: [game('2026-05-01')], before: [] }, impact, days)).toBe('Impact: 1 game in this data, on May 1, 2026, usually as top.')
  })
})

describe('over the list', () => {
  it('says once what is not known of the opponent, and why', () => {
    const rival = (rest: Partial<Starter>) => rivalUnknownCopy(starter('mid', '', { player: 'Saint', ...rest }), 'LYON')
    expect(rival({})).toBeNull()
    expect(rival({ player: null })).toBe('LYON has no Mid starter confirmed.')
    expect(rival({ recordedGames: 0 })).toBe('What Saint plays is not known: no games in this data.')
    expect(rival({ manualPool: true })).toBe('What Saint plays as Mid is not known: no record in this role.')
    expect(rival({ windowGames: 0 })).toBe('What Saint plays now is not known: no games in this data in the last 365 days.')
    expect(rival({ windowGames: 9 })).toBe(
      'What else Saint plays is not known: only 9 games in this data in the last 365 days.',
    )
  })

  it('says of Frog that this is what pros pick, next to the line that says that there are no games', () => {
    expect(ownNote(frog, true)).toBe('This is what pros pick as Top.')
    expect(numberCopy(runway(createSeries(), 0, 'us', frog), 0, same)).toBe('No comfort picks in this data.')
    expect(ownNote(loki, true)).toBeNull()
    expect(ownNote(loki, false)).toBe('Games of Loki from before the last 365 days are not in this app.')
  })

  it('splits the big number: nobody should read that Loki has three comfort picks', () => {
    const six = play([...ROLES.map((role, index) => [1, 'them', 'pick', 'ABCDE'[index]!, role] as const), [1, 'us', 'pick', 'F', 'mid']].map((step) => [...step] as Parameters<typeof play>[0][number]))
    const at = (who: Starter, game: number) => numberCopy(runway(six, game, 'us', who), game, same)
    expect(at(loki, 1)).toBe('1 comfort pick to choose from in Game 2.')
    expect(at(practice(loki, 'P', 'Q'), 1)).toBe('1 comfort pick and 2 to practice to choose from in Game 2.')
    expect(at(loki, 0)).toBe('7 comfort picks when picking F, 1 left now.')
    expect(at(practice(loki, 'P', 'Q'), 0)).toBe('7 comfort picks and 2 to practice when picking F, 3 left now.')
  })

  it('puts what is to practice first when there is nothing else', () => {
    const at = (who: Starter, series = createSeries(), game = 0) => numberCopy(runway(series, game, 'us', who), game, same)
    expect(at(practice(frog, 'P'))).toBe('1 to practice and no comfort picks in Game 1.')
    // Of a player who had some, they are gone.
    const short = starter('mid', 'A', { player: 'Loki' })
    expect(at(practice(short, 'P', 'Q'), play([[1, 'them', 'pick', 'A', 'mid']]), 1)).toBe('2 to practice and no comfort picks left in Game 2.')
  })
})

describe('the line about the most picked one', () => {
  it('asks the question, answers with a fact of the plan and carries its sample', () => {
    const { whyNot, total } = listOf(saintPicks)
    expect(whyNotCopy(whyNot!, 'X', total, 'mid', teams)).toEqual({
      text: 'Why not X? Saint picks it in Game 3.',
      sample: '36% of Mid picks, 102 of 282',
    })
    const banned = play([[2, 'them', 'ban', 'X']])
    expect(whyNotCopy(listOf(banned).whyNot!, 'X', total, 'mid', teams).text).toBe('Why not X? LYON bans it in Game 2.')
  })
})

describe('folded under the champions that the staff is asked about', () => {
  const candidate = (championId: string, picks: number, open = [0, 1, 2, 3, 4]): Candidate => ({
    championId,
    open,
    closings: [],
    rival: { has: false, games: null },
    picks,
    isMarked: false,
  })
  const whole = {
    total: 872,
    shown: ['A', 'B', 'C', 'D', 'E'].map((id, index) => candidate(id, 50 - index)),
    whyNot: candidate('Z', 90, [0]),
    marked: [candidate('M', 3)],
    more: [candidate('F', 40), candidate('G', 30), candidate('Z', 90, [0])],
  }
  const ids = (list: Candidate[]) => list.map(({ championId }) => championId).join('')

  it('leaves them out, in the same order, and brings up the ones after them', () => {
    const left = withoutAsked(whole, new Set(['B', 'F', 'M']), 5)
    expect([ids(left.shown), ids(left.more), ids(left.marked), left.total]).toEqual(['ACDEG', 'Z', '', 872])
    // The reason of the one that is missing is still the plan. Asked about, it is no longer missing.
    expect(left.whyNot?.championId).toBe('Z')
    expect(withoutAsked(whole, new Set(['Z']), 5).whyNot).toBeNull()
    expect(withoutAsked(whole, new Set(), 5)).toEqual(whole)
    expect(ids(withoutAsked(whole, new Set('ABCDEFGZM'), 5).shown)).toBe('')
  })

  it('says how many are left, how many wait for an answer and which ones it does not repeat', () => {
    expect([foldCopy(6), foldCopy(0), foldCopy(null)]).toEqual([
      'What to practice: 6 more that pros pick',
      'What to practice: nothing else that pros pick',
      'What to practice',
    ])
    expect([playedBeforeCopy(6, 0), playedBeforeCopy(6, 1), playedBeforeCopy(6, 6), playedBeforeCopy(1, 1)]).toEqual([
      '6 played before, unlit now.',
      '5 played before, unlit now.',
      '6 played before, all answered.',
      '1 played before, and answered.',
    ])
    expect(alsoAskedCopy(['Hwei', 'Azir', 'Viktor'], 'Loki', 5)).toBe(
      'By the same rule, Hwei, Azir and Viktor are on this list too. Loki played them before: see all 5 games.',
    )
    expect(alsoAskedCopy(['Hwei'], 'Loki', 3)).toBe('By the same rule, Hwei is on this list too. Loki played it before: see all 3 games.')
  })
})

describe('the rest', () => {
  it('names the minimum wherever it matters', () => {
    expect(moreCopy(6, 'mid')).toBe('6 more with 10 or more picks as Mid')
    expect(emptyCopy('bot')).toBe(
      'Nothing left to list: every champion with 10 or more pro picks as Bot is in this pool, or you removed it.',
    )
    expect(ruleCopy(listOf(), 'us', 'mid', teams, examplePlanner)).toBe(
      "Champions outside Loki's pool with 10 or more of the 282 Mid picks of the last 365 days, Example League 2029. Order: open in more games of this plan, then not in Saint's pool, then picked more by pros. These are counts of this data, not advice.",
    )
  })

  it('does not say that it orders by an opponent that nobody knows', () => {
    const unknown = { ...teams, them: { ...teams.them, starters: lineups({}).them.starters } }
    expect(ruleCopy(listOf(undefined, unknown), 'us', 'mid', unknown, examplePlanner)).toMatch(/of this plan, then picked more by pros\./)
  })

  it('says what was done in one line of a phone', () => {
    expect(markedCopy('Annie', true)).toBe('Annie added to practice. Undo takes it back.')
    expect(markedCopy('Annie', false)).toBe('Annie is off the list to practice.')
  })

  it('goes to the sheet with its games and its sample', () => {
    const says = (openIn: string) => sheetPracticeCopy(one('X', saintPicks), 'Azir', 872, openIn)
    expect(says('Open in all 5 games.')).toBe('Azir (open in all 5 games; 102 of 872 picks)')
    expect(says("Open in Games 1 to 3. LYON bans it in Game 2, after Loki's turn. Saint picks it in Game 3, after Loki's turn.")).toBe(
      "Azir (open in Games 1 to 3, LYON bans it in Game 2, after Loki's turn, Saint picks it in Game 3, after Loki's turn; 102 of 872 picks)",
    )
  })
})

const REAL = new URL('../../../../derived/web/planner.json', import.meta.url)
describe.skipIf(!existsSync(REAL))('with the real teams, the eight as ours against each of the others', () => {
  it('never advises, promises or leaves a hole, whoever the player is', () => {
    const planner = JSON.parse(readFileSync(REAL, 'utf-8')) as Planner
    const names = new Map(planner.champions.map(({ id, name }) => [id, name]))
    let lists = 0
    for (const us of planner.teams) {
      for (const them of planner.teams) {
        if (us === them) continue
        const both: Lineups = { us, them }
        for (const series of [createSeries(), exampleSeries(both)]) {
          for (const role of ROLES as readonly Role[]) {
            const list = practiceOf({ series, lineups: both, champions: planner.champions, side: 'us', role })!
            const [who, rival] = [us, them].map((team) => team.starters.find((s) => s.role === role)!)
            const all = [...list.shown, ...list.more]
            const said = [
              numberCopy(runway(series, 0, 'us', who!), 0, (id) => names.get(id)!),
              ownNote(who!, true),
              rivalUnknownCopy(rival!, them.name),
              ruleCopy(list, 'us', role, both, planner),
              ...all.flatMap((c) => [openCopy(c, 5, both), prosShareCopy(c, list.total), rivalCopy(c, rival!)]),
              list.whyNot && whyNotCopy(list.whyNot, names.get(list.whyNot.championId)!, list.total, role, both).text,
            ].filter((text) => text !== null)
            expect(said.join('\n')).not.toMatch(/undefined|NaN|null|should|recommend|better|best|\bwin|will play|suits/i)
            expect(all.every((c) => c.picks >= 10)).toBe(true)
            lists++
          }
        }
      }
    }
    expect(lists).toBe(560)
  })
})
