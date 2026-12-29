/** What the screen says about pools that the coach changed. The champions are examples. */
import { describe, expect, it } from 'vitest'
import { examplePlanner as planner } from '../../data/example.ts'
import { applyNotes, editNotes, type Edit, type Note } from '../../engine/crew.ts'
import { chanceAt } from '../../engine/curve.ts'
import { contested, costOf, painOf } from '../../engine/decision.ts'
import { lineups, play, starter } from '../../engine/fixtures.ts'
import { headline } from '../../engine/headline.ts'
import { isMilder, runway } from '../../engine/runway.ts'
import { createSeries } from '../../engine/series.ts'
import { squeezeOf } from '../../engine/squeeze.ts'
import type { RecordLight, Starter } from '../../engine/types.ts'
import { changesCopy, gamesCopy } from '../pool/copy.ts'
import {
  costUnknownCopy,
  holderCopy,
  holdersOf,
  squeezeAnswerCopy,
  squeezeCostCopy,
  squeezeCurveCopy,
  squeezeOthersCopy,
  squeezePoolCopy,
} from '../scout/copy.ts'
import { gamesAheadCopy } from './look-ahead-copy.ts'
import {
  costCopy,
  curveCopy,
  headlineCopy,
  laneCopy,
  lightCopy,
  nobodyCopy,
  optionsCopy,
  outsideNote,
  painCopy,
  recordNote,
  yoursTitle,
} from './copy.ts'

const same = (id: string) => id
const chance = (options: number) => chanceAt(planner.curve, options)
const loki = starter('mid', 'ABCDEFG', { player: 'Loki', windowGames: 32 }) as Starter<RecordLight>
const frog = starter('top', '', {
  player: 'Frog',
  playerId: null,
  recordedGames: 0,
  windowGames: 0,
}) as Starter<RecordLight>
const impact = starter('support', '', {
  player: 'Impact',
  manualPool: true,
  recordedGames: 99,
  recordedRole: 'top',
}) as Starter<RecordLight>

const write = (who: Starter<RecordLight>, edit: Edit, ids: string) =>
  applyNotes(
    who,
    [...ids].reduce<readonly Note[]>(
      (notes, id) => editNotes(notes, who.lights.some((light) => light.championId === id), id, edit),
      [],
    ),
  )
/** Roles with a record longer than any of the ones that a test talks about. */
const long = Object.fromEntries(
  (['top', 'jungle', 'bot', 'support'] as const).map((role) => [role, starter(role, 'abcdefghij')]),
)
const at = (who: Starter, game = 0, series = createSeries()) => runway(series, game, 'us', who)
const lane = (view: ReturnType<typeof at>) => laneCopy(view, planner, same)

describe('Frog, with a list of the coach', () => {
  const three = at(write(frog, 'add', 'XYZ'))

  it('says whose champions they are, and gives no percentage, sample or median', () => {
    expect(lane(three)).toEqual(['3 added by you', 'no games in this data'])
    expect(optionsCopy(three, 0, same)).toBe(
      'Frog has 3 champions to choose from in Game 1: all 3 added by you.',
    )
    expect(curveCopy(three, chance)).toBe('No percentage: it only describes champions with pro games.')
    expect(recordNote(three.record, three.starter, planner.coverage)).toBe(
      'No games of Frog in this data. It does not cover the Rival League 2029. These comfort picks are your list.',
    )
  })

  it('raises the alert in the headline without a number that does not exist', () => {
    const teams = lineups({ ...long, top: three.starter, mid: loki })
    const { title, detail } = headlineCopy(headline(createSeries(), teams), teams, planner, chance)
    expect(title).toBe('Top is running short in Game 1.')
    expect(detail).toBe(
      'Frog has 3 champions to choose from: all 3 added by you. No percentage: it only describes champions with pro games.',
    )
  })

  it('has no alert with six', () => expect(at(write(frog, 'add', 'UVWXYZ')).level).toBe('clear'))

  it('keeps the alert quiet while the list is being written', () => {
    const teams = lineups({ top: three.starter, mid: loki })
    expect(headline(createSeries(), teams, (view) => view.starter.role === 'top').kind).toBe('shortest')
  })
})

describe('Loki, with one light removed', () => {
  const six = at(write(loki, 'remove', 'B'))

  it('has a smaller number, and says that the curve is the one from before', () => {
    expect(six.options).toBe(6)
    expect(lane(six)).toEqual(['7 comfort picks, 1 removed', 'league median 9'])
    expect(optionsCopy(six, 0, same)).toBe(
      'Loki has 6 champions to choose from in Game 1: 7 comfort picks, and you removed 1.',
    )
    // The invented curve gives 80% to 7 and 75% to 6: the record still has 7.
    expect(curveCopy(six, chance)).toBe(
      'In this data, before your change: with 7 left, pros picked a comfort champion 80% of the time (200 picks).',
    )
  })

  it('says it next to every percentage: headline, contested and squeeze', () => {
    const teams = lineups({ mid: six.starter }, { mid: six.starter })
    const pain = painCopy(painOf(createSeries(), teams, 0, 'A', planner.curve), teams, 'A')!
    expect(pain.lines[0]!.change).toMatch(/^80% with 7 left in this data, before your change \(200 picks\), 75% with 6/)
    const [squeezed] = squeezeOf(createSeries(), teams, 0, planner.curve).runways
    expect(squeezed!.runway.left).toBe(6)
    expect(squeezeCurveCopy(squeezed!)).toBe(
      'In this data, before your change. With 7 options, pros picked a comfort champion 80% of the time (200 picks). With 6, 75% (100 picks).',
    )
    expect(squeezePoolCopy(squeezed!.runway)).toBe('Pool from 32 games. You changed it.')
    const short = write(loki, 'remove', 'ABCD')
    const alone = lineups({ ...long, mid: short })
    expect(headlineCopy(headline(createSeries(), alone), alone, planner, chance).detail).toBe(
      'Loki has 3 champions to choose from: 7 comfort picks, and you removed 4. In this data, before your changes: with 7 left, pros picked a comfort champion 80% of the time (200 picks).',
    )
  })

  it('has no percentage in an alert that counts what the coach added: it is only for comfort picks', () => {
    const series = play([...'ABCDE'].map((id, game) => [game + 1, 'us', 'pick', id, 'mid']))
    const said = (edit: 'add' | 'practice') => {
      const teams = lineups({ ...long, mid: write(loki, edit, 'X') })
      return headlineCopy(headline(series, teams), teams, planner, chance)
    }
    expect(said('add')).toEqual({
      title: 'Mid is running short in Game 5.',
      detail: 'Loki has 4 champions to choose from: 3 comfort picks and 1 that you added.',
    })
    expect(said('practice').detail).toBe('Loki has 3 comfort picks and 1 to practice.')
  })

  it('tells what was removed from what was never there', () => {
    expect(outsideNote(six, 'B')).toBe('removed by you')
    expect(outsideNote(six, 'Z')).toBe('not a comfort pick')
    expect(outsideNote(at(write(frog, 'add', 'X')), 'Z')).toBe('not on your list')
  })

  it('counts the cost on its own options, and the curve on the record', () => {
    const teams = lineups({ mid: six.starter })
    const [cost] = costOf(createSeries(), teams, 0, { kind: 'pick', side: 'us', role: 'mid', championId: 'A' })
    expect(cost).toMatchObject({ from: 6, to: 5, recorded: 6, edited: true })
  })
})

describe('a headline that compares runways', () => {
  const say = (us: Parameters<typeof lineups>[0]) => {
    const teams = lineups({ ...long, ...us })
    return headlineCopy(headline(createSeries(), teams), teams, planner, chance)
  }

  it('compares records, and explains the smaller number of a list', () => {
    const { title, detail } = say({ top: write(frog, 'add', 'UVWXYZ'), mid: loki })
    expect(title).toBe("Mid is Harbor's shortest runway in this data.")
    expect(detail).toMatch(/^Top has 6, from your list\. Loki has 7 comfort picks in 32 games in this data in the last 365 days\./)
  })

  it('stays as it was while the coach has changed nothing', () => {
    expect(say({ mid: loki }).title).toBe("Mid is Harbor's shortest runway.")
    const known = say({ top: frog, mid: loki })
    expect(known.title).toBe('Mid is the shortest known runway.')
    expect(known.detail).toMatch(/ Top has no games in this data\.$/)
  })

  it('does not let what was added to a record change which one is shorter', () => {
    const bot = starter('bot', 'HIJKLMNO', { player: 'Bot' }) as Starter<RecordLight>
    // On the screen: mid 9 and bot 8. On record: mid 7 and bot 8.
    const { title, detail } = say({ mid: write(loki, 'add', 'XY'), bot })
    expect(title).toBe("Mid is Harbor's shortest runway in this data.")
    expect(detail).toMatch(/^Loki starts with 9 champions: 7 comfort picks and 2 that you added\./)
    const fewer = say({ mid: loki, bot: write(bot, 'remove', 'HI') })
    expect(fewer.title).toBe("Mid is Harbor's shortest runway in this data.")
    expect(fewer.detail).toMatch(/^Bot has 6 after your changes\. Loki has 7/)
  })

  it('says why a player with few games is not the shortest', () => {
    const rookie = starter('top', 'AB', { player: 'Rookie', windowGames: 9 })
    const { title, detail } = say({ top: rookie, mid: loki })
    expect(title).toBe("Mid is Harbor's shortest runway with enough games.")
    expect(detail).toMatch(/^Top has 2, from only 9 games in this data\. Loki has 7/)
  })

  it('says the same in Squeeze, where the list goes apart', () => {
    const list = write({ ...impact, lights: [] }, 'add', 'WXYZ')
    const report = squeezeOf(createSeries(), lineups({ mid: 'M' }, { mid: loki, support: list }), 0, planner.curve)
    expect(squeezeAnswerCopy(report, 'Summit', 0)).toBe(
      "In this data, Summit's shortest runway in Game 1 is Mid: 7 comfort picks.",
    )
    expect(squeezeOthersCopy(report)).toBe('Support has 4, from your list.')
    expect(report.runways.map(({ runway }) => runway.starter.role)).toEqual(['mid'])
    expect(report.lists.map(({ runway }) => runway.starter.role)).toEqual(['support'])
    expect(squeezeCurveCopy(report.lists[0]!)).toBe('No percentage: you wrote this pool.')
    expect(squeezePoolCopy(report.lists[0]!.runway)).toBe('')
    const alone = squeezeOf(createSeries(), lineups({ mid: 'M' }, { support: list }), 0, planner.curve)
    expect(squeezeAnswerCopy(alone, 'Summit', 0)).toBe(
      "Not enough games in this data to measure Summit's runways in Game 1.",
    )
    expect(squeezeOthersCopy(alone)).toBe('Support has 4, from your list.')
  })
})

describe('Loki, with one light added', () => {
  const plus = write(loki, 'add', 'X')

  it('says how many are in this data and how many are not', () => {
    expect(lane(at(plus))).toEqual(['7 comfort picks + 1 yours', 'league median 9'])
    expect(curveCopy(at(plus), chance)).toMatch(/^In this data, before your change: with 7 left/)
  })

  it('shows when the note alone keeps the alert away', () => {
    const series = play([...'ABC'].map((id, game) => [game + 1, 'us', 'pick', id, 'mid']))
    const view = at(plus, 3, series)
    expect([view.options, view.level]).toEqual([5, 'clear'])
    expect(lane(view)).toEqual(['4 comfort picks + 1 yours', 'in this data: low'])
    expect(curveCopy(view, chance)).toMatch(/with 4 left, pros picked a comfort champion 60%/)
  })

  it('has no percentage for the champion that was added', () => {
    const teams = lineups({ mid: plus }, { mid: 'XYZW' })
    const pain = painCopy(painOf(createSeries(), teams, 0, 'X', planner.curve), teams, 'X')!
    expect(pain.lines[0]!.change).toBe('on your list, so it has no percentage')
    expect(pain.summary).toBe('Nothing to compare: your list has no percentages.')
  })
})

describe('what is to practice', () => {
  const both = (who: Starter<RecordLight>, ...edits: [Edit, string][]) =>
    applyNotes(
      who,
      edits.reduce<readonly Note[]>(
        (notes, [edit, id]) => editNotes(notes, who.lights.some((light) => light.championId === id), id, edit),
        [],
      ),
    )
  const two = both(loki, ['practice', 'X'], ['practice', 'Y'])

  it('counts in the big number, and is never read as a comfort pick', () => {
    expect(at(two)).toMatchObject({ options: 9, recorded: { options: 7 }, changes: { added: 0, practice: 2, removed: 0 } })
    expect(lane(at(two))).toEqual(['7 + 2 to practice', 'league median 9'])
    expect(optionsCopy(at(two), 0, same)).toBe(
      'Loki has 9 champions to choose from in Game 1: 7 comfort picks and 2 to practice.',
    )
    const roles = ['top', 'jungle', 'mid', 'bot', 'support'] as const
    const six = play([...roles.map((role, index) => [1, 'them', 'pick', 'ABCDE'[index]!, role] as const), [1, 'us', 'pick', 'F', 'mid']].map((step) => [...step] as Parameters<typeof play>[0][number]))
    expect(optionsCopy(at(two, 1, six), 1, same)).toBe(
      'Loki has 3 champions to choose from in Game 2: 1 comfort pick and 2 to practice.',
    )
  })

  it('goes with the curve of the comfort picks alone, whose number is on the screen', () => {
    expect(curveCopy(at(two), chance)).toBe('With 7 comfort picks, pros took one 80% of the time (200 picks).')
    // With other changes the number of the record is not there, so it says from when it is.
    expect(curveCopy(at(both(loki, ['add', 'W'], ['practice', 'X'])), chance)).toMatch(/^In this data, before your changes: with 7 left/)
  })

  it('goes apart from what the coach added and took out, which the panel says whole', () => {
    const all = both(loki, ['remove', 'A'], ['add', 'W'], ['practice', 'X'], ['practice', 'Y'])
    expect(at(all).options).toBe(9)
    expect(lane(at(all))[0]).toBe('7 + 2 to practice')
    expect(optionsCopy(at(all), 0, same)).toBe(
      'Loki has 9 champions to choose from in Game 1: 7 comfort picks, and you removed 1 and added 1, plus 2 to practice.',
    )
  })

  it('of a player without games is all that there is, and says so', () => {
    const top = both(frog, ['practice', 'X'], ['practice', 'Y'])
    expect(lane(at(top))).toEqual(['2 to practice', 'no games in this data'])
    expect(optionsCopy(at(top), 0, same)).toBe('Frog has 2 champions to choose from in Game 1: 2 to practice and no comfort picks.')
    expect(recordNote('no-games', top, planner.coverage)).toMatch(/It does not cover the Rival League 2029\.$/)
    // Nobody knows more of the player than before: no alert, and the headline is the same, with who has no games.
    expect(at(top).level).toBe('unknown')
    const said = (who: Starter) => {
      const teams = lineups({ ...long, top: who, mid: loki })
      return headlineCopy(headline(createSeries(), teams), teams, planner, chance)
    }
    expect(said(top)).toEqual(said(frog))
    expect(said(top).title).toBe('Mid is the shortest known runway.')
    expect(said(top).detail).toMatch(/ Top has no games in this data\.$/)
  })

  it('of a player with few games says how many of the number are to practice', () => {
    const horder = both(starter('bot', 'AB', { player: 'Horder', windowGames: 9 }) as Starter<RecordLight>, ['practice', 'X'])
    expect(at(horder).level).toBe('unknown')
    const teams = lineups({ ...long, bot: horder, mid: loki })
    expect(headlineCopy(headline(createSeries(), teams), teams, planner, chance).detail).toMatch(/^Bot has 3, 1 of them to practice\. /)
  })

  it('is a champion, and no comfort pick, in what would be left in the games to come', () => {
    const ahead = [null, { method: 'one-a-game' as const, left: 8, chances: new Map() }]
    expect(gamesAheadCopy(ahead, at(two).edited)).toBe('About 8 champions in Game 2.')
    expect(gamesAheadCopy(ahead)).toBe('About 8 comfort picks in Game 2.')
  })

  it('says it in every other place where a champion of the coach has a name', () => {
    expect(gamesCopy(two.lights.at(-1)!)).toBe('To practice, added by you')
    expect(changesCopy(both(loki, ['add', 'W'], ['practice', 'X']))).toBe('1 added and 1 to practice')
    expect(lightCopy('Zed', { kind: 'available' }, false, null, 'known', { added: true, practice: true })).toBe(
      'Zed, available, to practice, added by you',
    )
    const teams = lineups({ mid: two }, { mid: 'XAB' })
    // The opponent has X. For Loki it is not a comfort pick, so nobody fights over it.
    expect([...contested(teams)]).toEqual(['A', 'B'])
    expect(holdersOf('X', teams.us)).toEqual([])
    expect(holdersOf('A', teams.us)).toHaveLength(1)
  })

  it('never says that Banning one takes a comfort pick', () => {
    const teams = lineups({ mid: two }, { mid: 'ABC' })
    const ban = { kind: 'ban', side: 'them', role: null, championId: 'X' } as const
    expect(costCopy(ban, costOf(createSeries(), teams, 0, ban), 0, 4, 'X', null)).toBe('Banning X takes an option away in Game 1 only.')
  })
})

describe('Impact, who has games in another role', () => {
  it('is never called a player without games', () => {
    expect(lane(at(write(impact, 'add', 'XY')))).toEqual(['2 added by you', 'record is as top'])
    expect(recordNote('new-role', write(impact, 'add', 'X'), planner.coverage)).toBe(
      '99 games in this data, usually as top. No record as support. These comfort picks are your list.',
    )
  })
})

describe('the rest of the app', () => {
  it('names the hand of the coach to screen readers in every state', () => {
    const label = (state: Parameters<typeof lightCopy>[1], coach: Parameters<typeof lightCopy>[5]) =>
      lightCopy('Zed', state, false, null, 'no-games', coach)
    expect(label({ kind: 'available' }, { added: true })).toBe('Zed, available, added by you')
    expect(label({ kind: 'used', game: 1 }, { added: true })).toBe('Zed, played in Game 2, added by you')
    expect(label({ kind: 'banned' }, { added: true, marked: true })).toBe(
      'Zed, banned in this game, added by you, highlighted by you',
    )
    expect(lightCopy('Zed', { kind: 'available' }, false, 4, 'known', { note: 'removed by you' })).toBe(
      'Zed, available, removed by you',
    )
  })

  it('says of a champion without games only that, wherever it is', () => {
    const kayle = 'no-games:kayle'
    const list = applyNotes(frog, [{ championId: kayle, change: 'added', marked: false }])
    expect(gamesCopy(list.lights[0]!)).toBe('Added by you, no games in this data')
    expect(lightCopy('Kayle', { kind: 'available' }, false, null, 'no-games', { added: true, note: 'no games in this data' })).toBe(
      'Kayle, available, added by you, no games in this data',
    )
    expect(outsideNote(at(loki), kayle)).toBe('no games in this data')
    // It counts like any other, and is played and banned like any other.
    expect(at(list)).toMatchObject({ options: 1, recorded: { options: 0 } })
    const series = play([[1, 'them', 'pick', kayle, 'top']])
    expect(at(list, 1, series).options).toBe(0)
  })

  it('does not call unknown a player with a list', () => {
    const full = { jungle: 'A', mid: 'A', bot: 'A', support: 'A' }
    const teams = lineups({ ...full, top: write(frog, 'add', 'X') }, { ...full, top: 'A' })
    expect(nobodyCopy(teams)).toBe(
      'Not a comfort pick for any player with enough games in this data. Not on your list for Frog.',
    )
  })

  it('says whose cost is not known, and stops once the pool is written', () => {
    const rest = { jungle: 'J', mid: 'M', bot: 'B', support: 'S' }
    const cost = (top: Starter) =>
      costUnknownCopy(squeezeOf(createSeries(), lineups({ ...rest, top }, { top: 'ABC' }), 0, planner.curve).costUnknown)
    expect(cost(frog)).toBe('Not known for Top Frog')
    expect(cost(write(frog, 'add', 'X'))).toBeNull()
  })

  it('does not call free "in this data" what the coach took out of the record', () => {
    expect(squeezeCostCopy([])).toBe('Costs us nothing in this data')
    expect(squeezeCostCopy([], true)).toBe('Costs us nothing, counting your changes')
  })

  it('finds the champions of the list among the bans of the opponent', () => {
    const { us } = lineups({ top: write(frog, 'add', 'A'), mid: 'AB' })
    expect(holdersOf('A', us).map((holder) => [holder.player, holder.games])).toEqual([
      ['mid player', 2],
      ['Frog', null],
    ])
    expect(holderCopy(holdersOf('A', us))).toBe('Comfort pick of mid player (2 games) and Frog (your list).')
    expect(holderCopy([{ role: 'top', player: 'Frog', games: null, lastPlayed: null }])).toBe(
      'On your list for Frog.',
    )
  })
})

describe('an alert that is milder for what the coach wrote', () => {
  /** One of the three is gone after Game 1: two are left to choose from in Game 2. */
  const series = play([[1, 'us', 'pick', 'A', 'mid']])
  const three = starter('mid', 'ABC', { player: 'Loki', windowGames: 32 }) as Starter<RecordLight>
  const of = (who: Starter, game = 1) => runway(series, game, 'us', who)

  it('says what the data says in the place of how many are left, and marks the game', () => {
    const picked = play([[2, 'us', 'pick', 'B', 'mid']], series)
    const view = (who: Starter) => runway(picked, 1, 'us', who)
    expect([view(three).level, laneCopy(view(three), planner, same)[1]]).toEqual(['critical', '1 left now'])
    expect(isMilder(view(three))).toBe(false)
    for (const edit of ['add', 'practice'] as const) {
      const helped = view(write(three, edit, 'X'))
      // The rule of the alert is the one of always: what changes is what is said of it.
      expect([helped.options, helped.level, isMilder(helped)]).toEqual([3, 'low', true])
      expect(laneCopy(helped, planner, same)[1]).toBe('in this data: critical')
      expect(yoursTitle(helped)).toBe('With your changes. In this data: 2, critical.')
    }
  })

  it('is not one when the alert is the same, harsher, or of somebody without a record', () => {
    expect(isMilder(of(three, 0))).toBe(false)
    expect(isMilder(of(write(three, 'remove', 'B')))).toBe(false)
    expect(isMilder(of(write(starter('mid', 'ABCDEFGH', { player: 'Loki', windowGames: 32 }) as Starter<RecordLight>, 'add', 'X')))).toBe(false)
    expect(isMilder(runway(createSeries(), 0, 'us', write(frog, 'add', 'XYZ')))).toBe(false)
  })
})
