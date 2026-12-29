import { describe, expect, it } from 'vitest'
import { examplePlanner as planner } from '../../data/example.ts'
import { costOf, painOf, type Action } from '../../engine/decision.ts'
import { lineups, play, starter } from '../../engine/fixtures.ts'
import { runway, starterOf } from '../../engine/runway.ts'
import { createSeries, type Series } from '../../engine/series.ts'
import {
  costCopy,
  costLines,
  laneCopy,
  lightCopy,
  nobodyCopy,
  optionsCopy,
  outsideCopy,
  painCopy,
  prosCopy,
  recordNote,
  removedCopy,
  turnCopy,
} from './copy.ts'

const same = (id: string) => id
const teams = lineups({ mid: 'ABCDE' }, { mid: 'AXYZWV' })
const mid = (series: Series, game = 0) => runway(series, game, 'us', starterOf(teams, 'us', 'mid'))
const lines = (series: Series, game = 0) => laneCopy(mid(series, game), planner, same)

describe('the lines next to the big number', () => {
  it('give the sample and say what the median belongs to', () => {
    expect(lines(createSeries())).toEqual(['from 40 games', 'league median 9'])
  })

  it('leave the median out where the league has none, instead of saying "null"', () => {
    const none = {
      ...planner,
      baselines: { ...planner.baselines, mid: { players: 0, medianLights: null } },
    }
    expect(laneCopy(mid(createSeries()), none, same)).toEqual(['from 40 games', null])
    const edited = { ...mid(createSeries()), edited: true }
    expect(laneCopy(edited, none, same)[1]).toBeNull()
  })

  it('tell the options at the pick from the ones left now', () => {
    const picked = play([[1, 'us', 'pick', 'A', 'mid']])
    expect(lines(picked)).toEqual(['options at pick', '4 left now'])
    expect(optionsCopy(mid(picked), 0, same)).toBe(
      'mid player had 5 comfort picks to choose from when picking A. 4 are left now.',
    )
    const later = play(
      [
        [1, 'them', 'pick', 'B', 'mid'],
        [1, 'them', 'pick', 'C', 'top'],
      ],
      picked,
    )
    expect(lines(later)).toEqual(['options at pick', '2 left now'])
    expect(optionsCopy(mid(later), 0, same)).toBe(
      'mid player had 5 comfort picks to choose from when picking A. Later turns took 2 more: 2 are left now.',
    )
  })

  it('say why a pick no longer holds', () => {
    const broken = play([
      [2, 'us', 'pick', 'A', 'mid'],
      [1, 'them', 'pick', 'A', 'mid'],
    ])
    expect(lines(broken, 1)).toEqual(['A is gone:', 'played in Game 1'])
  })

  it('keep saying that there are not enough games, also after the pick', () => {
    const rookie = starter('mid', 'AB', { windowGames: 9 })
    const picked = play([[1, 'us', 'pick', 'A', 'mid']])
    expect(laneCopy(runway(createSeries(), 0, 'us', rookie), planner, same)[0]).toBe(
      'Not enough games',
    )
    expect(laneCopy(runway(picked, 0, 'us', rookie), planner, same)[0]).toBe('Not enough games')
  })
})

describe('the turn that waits, next to the button that fills it', () => {
  const [empty] = createSeries().games

  it('says whose it is, and that a pick for the other team goes somewhere else', () => {
    expect(turnCopy(0, 0, empty!, teams)).toBe('Next: turn 1, Harbor bans.')
    expect(turnCopy(6, 6, empty!, teams)).toBe('Next: turn 7, Harbor picks.')
    expect(turnCopy(7, 9, empty!, teams)).toBe(
      'Next: turn 8, Summit picks. This one goes in turn 10, for Harbor.',
    )
  })

  it('says nothing when the button changes a pick, or nothing waits', () => {
    const [draft] = play([[1, 'us', 'pick', 'A', 'mid']]).games
    expect(turnCopy(7, 6, draft!, teams)).toBeNull()
    expect(turnCopy(null, null, empty!, teams)).toBeNull()
  })
})

describe('where pros pick a champion that nobody here has', () => {
  it('goes with its sample, and with the time it is from', () => {
    expect(prosCopy('support', { picks: [0, 0, 0, 2, 79] }, 365)).toBe(
      'Pros picked it as Support 79 of 81 times in the last 365 days.',
    )
    expect(prosCopy('top', { picks: [0, 0, 0, 0, 0], allPicks: [5, 0, 1, 0, 0] }, 365)).toBe(
      'Pros picked it as Top 5 of 6 times since the data starts.',
    )
    expect(prosCopy('mid', {}, 365)).toBe('')
  })
})

describe('the cost before deciding', () => {
  const action: Action = { kind: 'pick', side: 'us', championId: 'A', role: 'mid' }

  it('is said for the next game, and lists every runway with its alert', () => {
    const costs = costOf(createSeries(), teams, 0, action)
    expect(costCopy(action, costs, 0, 4, 'A', mid(createSeries()))).toBe(
      'Playing A now leaves Mid with 4 comfort picks for Game 2.',
    )
    const { lost, regained } = costLines(costs, 4)
    expect(lost).toMatchObject([
      { change: '5 to 4 from Game 2', alert: { level: 'low', text: 'Low in Game 2' } },
      { change: '6 to 5 from Game 1', alert: null },
    ])
    expect(regained).toEqual([])
  })

  it('tells what a changed pick takes from what it gives back', () => {
    const rivals = lineups({ mid: 'ABCD' }, { mid: 'AXY', top: 'BZWVU' })
    const series = play([
      [1, 'us', 'pick', 'A', 'mid'],
      [4, 'us', 'pick', 'B', 'mid'],
    ])
    const costs = costOf(series, rivals, 0, { ...action, championId: 'B' })
    const { lost, regained } = costLines(costs, 4)
    // Their top loses B from Game 1. In Games 4 and 5 it was already gone.
    expect(lost.map((line) => `${line.runway}: ${line.change}`)).toEqual([
      'Top top player: 5 to 4 from Game 1 until Game 3',
    ])
    expect(regained.map((line) => `${line.runway}: ${line.change}`)).toEqual([
      'Mid mid player: 2 to 3 in Game 5',
      'Mid mid player: 2 to 3 from Game 1',
    ])
    // Going from critical to low is not a warning.
    expect(regained.map((line) => line.alert)).toEqual([null, null])
  })

  it('does not stretch a ban beyond its game', () => {
    const costs = costOf(createSeries(), teams, 0, { ...action, kind: 'ban', role: null })
    expect(costLines(costs, 4).lost.map((line) => line.change)).toEqual([
      '5 to 4 in Game 1',
      '6 to 5 in Game 1',
    ])
  })

  it('does not promise a cost after the last game', () => {
    expect(costCopy(action, [], 4, 4, 'A', mid(createSeries()))).toBe(
      'Game 5 is the last one: playing A costs nothing later.',
    )
  })

  it('does not call it free for a role without a record', () => {
    const top = runway(createSeries(), 0, 'us', starterOf(teams, 'us', 'top'))
    expect(costCopy({ ...action, role: 'top' }, [], 0, 4, 'A', top)).toBe(
      'What playing A costs Top later is unknown: its runway has no games to count.',
    )
  })
})

describe('a contested champion', () => {
  const pain = (series: Series, sides = teams) =>
    painCopy(painOf(series, sides, 0, 'A', planner.curve), sides, 'A')

  it('gives the chance before and after with its picks, and which drop is larger', () => {
    expect(pain(createSeries())).toMatchObject({
      intro: 'Chance of picking a comfort champion, now and if A leaves this game:',
      lines: [
        { side: 'us', change: '70% with 5 left (100 picks), 60% with 4 (100 picks)' },
        { side: 'them', change: '75% with 6 left (100 picks), 70% with 5 (100 picks)' },
      ],
      summary: 'The drop is larger for Harbor.',
    })
  })

  it('says when the chance does not move', () => {
    const deep = lineups({ mid: 'ABCDEFGH' }, { mid: 'AIJKLMNO' })
    const copy = pain(createSeries(), deep)!
    expect(copy.lines[0]!.change).toBe('stays at 80% with 8 or 7 left (200 picks)')
    expect(copy.summary).toBe('No drop for either team.')
  })

  it('does not compare without enough games', () => {
    const rookie = lineups({ mid: 'ABCDE' }, { mid: starter('mid', 'AX', { windowGames: 6 }) })
    const copy = pain(createSeries(), rookie)!
    expect(copy.lines[1]!.change).toBe('not enough games to give a chance')
    expect(copy.summary).toBe('Not enough games to compare both teams.')
  })

  it('describes past picks and never speaks of a cause', () => {
    const { source, ...rest } = pain(createSeries())!
    expect(source).toBe(
      'Each chance is the share of past pro picks with that many left. It describes them, not a cause.',
    )
    expect(JSON.stringify(rest)).not.toMatch(/cost|because|hurt|points?\b/)
  })
})

describe('a pick from outside the lights', () => {
  it('is only called "not a comfort pick" with enough games in this data', () => {
    expect(outsideCopy('known')).toBe('not a comfort pick')
    expect(outsideCopy('no-games')).toBe('no record in this role')
    expect(outsideCopy('new-role')).toBe('no record in this role')
    expect(outsideCopy('open-spot')).toBe('no record in this role')
    expect(outsideCopy('no-recent-games')).toBe('no recent games')
    expect(outsideCopy('small-sample')).toBe('not enough games')
  })

  it('says the same to screen readers', () => {
    const label = (record: 'known' | 'new-role') =>
      lightCopy('Zed', { kind: 'picked' }, false, null, record)
    expect(label('known')).toBe('Zed, picked in this game, not a comfort pick')
    expect(label('new-role')).toBe('Zed, picked in this game, no record in this role')
  })

  it('is not compared with a pool nobody knows', () => {
    const series = play([[1, 'us', 'pick', 'Z', 'top']])
    const top = runway(series, 0, 'us', starterOf(teams, 'us', 'top'))
    expect(optionsCopy(top, 0, same)).toBe('top player picked Z.')
  })

  it('names the players nothing can be said about', () => {
    const known = lineups(
      { top: 'A', jungle: 'A', mid: 'A', bot: 'A', support: 'A' },
      { top: 'A', jungle: 'A', mid: 'A', bot: 'A', support: 'A' },
    )
    expect(nobodyCopy(known)).toBe('Not a comfort pick for anyone in this matchup.')
    const [frog, ...others] = known.us.starters
    const partly = {
      ...known,
      us: { ...known.us, starters: [{ ...frog!, player: 'Frog', recordedGames: 0 }, ...others] },
    }
    expect(nobodyCopy(partly)).toBe(
      'Not a comfort pick for any player with enough games in this data. Unknown for Frog.',
    )
  })
})

describe('work that a change throws away', () => {
  it('is counted, and can be brought back', () => {
    expect(removedCopy('Games 4 and 5 are gone', { pick: 8, ban: 1 })).toBe(
      'Games 4 and 5 are gone: 8 picks and 1 ban removed. Undo brings them back.',
    )
    expect(removedCopy('Game 2 is empty', { pick: 0, ban: 1 })).toBe(
      'Game 2 is empty: 1 ban removed. Undo brings it back.',
    )
  })

  it('is not mentioned when there was none', () => {
    expect(removedCopy('New matchup', { pick: 2, ban: 0 }, { notes: true, twin: true })).toBe(
      'New matchup: 2 picks, your second plan, and your staff notes removed. Undo brings them back.',
    )
    expect(removedCopy('New matchup', { pick: 0, ban: 0 }, { notes: true })).toBe(
      'New matchup: your staff notes removed. Undo brings them back.',
    )
    expect(removedCopy('Games 4 and 5 are gone', { pick: 0, ban: 0 })).toBeNull()
  })
})

it('does not claim more than the record shows for a player who changes role', () => {
  const player = starter('support', '', { manualPool: true, recordedGames: 99, recordedRole: 'top' })
  expect(recordNote('new-role', player, planner.coverage)).toBe(
    '99 games in this data, usually as top. No record as support.',
  )
})
