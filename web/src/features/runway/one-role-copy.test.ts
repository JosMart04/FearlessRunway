/** What the view of one role says. On the match data, the words of the plan of the round, letter by letter. */
import { describe, expect, it } from 'vitest'
import { applyNotes, type Note } from '../../engine/crew.ts'
import { exampleSeries } from '../../engine/example.ts'
import { effectOf, gamesOpen, GROUPS, oneRole, type OneRole } from '../../engine/one-role.ts'
import { HAS_REAL_DATA, realData } from '../../engine/real-data.ts'
import { seriesToLoad } from '../../engine/real-opponent.ts'
import { runway, starterOf } from '../../engine/runway.ts'
import { createSeries, type Series } from '../../engine/series.ts'
import type { Lineups, RecordLight, Starter } from '../../engine/types.ts'
import { playedOnce, unlitOf } from '../../engine/unlit.ts'
import * as copy from './one-role-copy.ts'
import { firstDayOf } from './practice-copy.ts'
import { picksOf } from './real-copy.ts'

describe('what an answer changes', () => {
  const effect = (game: number, before: 'clear' | 'low' | 'critical', from: number) => ({ game, before, from, to: from + 1 })
  it('names the games that were critical or, without any, the ones that were low', () => {
    const effects = [effect(0, 'clear', 6), effect(2, 'low', 4), effect(3, 'critical', 2), effect(4, 'critical', 1)]
    expect(copy.effectCopy(effects, false)).toBe('It would take Game 4 from 2 to 3, Game 5 from 1 to 2.')
    expect(copy.effectCopy(effects, true)).toBe('Game 4 goes from 2 to 3, Game 5 from 1 to 2.')
    expect(copy.effectCopy(effects.slice(0, 2), false)).toBe('It would take Game 3 from 4 to 5.')
    expect(copy.effectCopy(effects.slice(0, 1), false)).toBe('One more option in 1 game.')
    expect(copy.effectCopy([], true)).toBe('It changes no game of this plan.')
  })

  it('says in which games it counts, also when there is none', () => {
    expect(copy.countsCopy('Azir', [0, 1, 2, 3, 4], 5)).toBe('Azir counts in all 5 games.')
    expect(copy.countsCopy('Corki', [], 5)).toBe('Corki counts in no game of this plan.')
  })
})

describe.skipIf(!HAS_REAL_DATA)('Mid of Cloud9 against LYON, on the match data', () => {
  const data = HAS_REAL_DATA ? realData() : (null as never)
  const setUp = () => {
    const { planner, nameOf, idOf } = data
    const lineups = data.lineupsOf('Cloud9', 'LYON')
    const real = seriesToLoad(data.replays, data.teamsOf('Cloud9', 'LYON'), lineups)!
    const loki = starterOf(lineups, 'us', 'mid')
    const source = { starter: loki, games: data.gamesOf(loki.playerId!), firstDay: firstDayOf(planner), nameOf }
    const unlit = unlitOf(source)
    const see = (series: Series, both: Lineups = lineups) => oneRole({ series, lineups: both, role: 'mid', unlit, nameOf })
    /** The same teams with what the staff says of Loki. */
    const said = (...notes: [string, Note['change']][]): Lineups => {
      const mid = applyNotes(
        loki as Starter<RecordLight>,
        notes.map(([name, change]) => ({ championId: idOf(name), change, marked: false })),
      )
      return { ...lineups, us: { ...lineups.us, starters: lineups.us.starters.map((one) => (one.role === 'mid' ? mid : one)) } }
    }
    const series = exampleSeries(lineups, 'bo5', real)
    return { planner, nameOf, idOf, lineups, real, loki, saint: starterOf(lineups, 'them', 'mid'), source, see, said, series, who: picksOf(real, series, lineups) }
  }
  const columnOf = ({ groups }: OneRole, id: string) => GROUPS.flatMap((one) => groups[one]).find(({ championId }) => championId === id)!

  it('says what both share and who spends it, with the sample and both medians', () => {
    const { planner, lineups, loki, saint, see, series, who } = setUp()
    const view = see(series)
    expect(copy.sharedCopy(view, loki, saint, planner.coverage)).toBe("6 of Loki's 7 comfort picks are Saint's too.")
    expect(copy.spentCopy(view, loki, who)).toBe('Of those 7, Loki picks 5 and Saint 2.')
    expect(copy.spentCopy(see(createSeries('bo5')), loki, picksOf(null, createSeries('bo5'), lineups))).toBe('')
    expect(copy.sampleCopy(loki, planner)).toBe(
      'Loki: 7 comfort picks from 32 games in this data since Jan 23, 2026. League medians for Mid: 10 comfort picks, 44 games (19 players, LCS and LEC 2026).',
    )
  })

  it('counts them itself when what the opponent plays is not known', () => {
    const { planner, nameOf, loki, source } = setUp()
    const lineups = data.lineupsOf('Cloud9', 'FlyQuest')
    const series = exampleSeries(lineups, 'bo5', null)
    const view = oneRole({ series, lineups, role: 'mid', unlit: unlitOf(source), nameOf })
    expect(copy.sharedCopy(view, loki, starterOf(lineups, 'them', 'mid'), planner.coverage)).toMatch(/^What Hwichan plays as Mid is not known\. /)
    expect(copy.spentCopy(view, loki, picksOf(null, series, lineups))).toBe(
      "Of Loki's 7 comfort picks, Loki picks 5, and nobody picks the other 2.",
    )
  })

  it('has the evidence of each unlit champion, with its real days', () => {
    const { planner, idOf, loki, saint, see, series } = setUp()
    const says = (name: string) => copy.evidenceCopy(columnOf(see(series), idOf(name)).unlit!, loki, saint, planner)
    expect(says('Azir')).toBe(
      'In this data, Loki: 10 games, the last on Aug 29, 2025. Saint: 6 since Jan 23, 2026, the last on Apr 19, 2026. Pros as Mid: 8 of the last 200 picks, May 24 to Oct 12, 2026.',
    )
    expect(says('Taliyah')).toContain('In this data, Loki: 9 games before Jan 23, 2026 and 1 since, on Oct 3, 2026.')
    const foot = (name: string) => copy.footCopy(columnOf(see(series), idOf(name)).unlit!)
    expect(foot('Azir')).toEqual({ games: '10 games', last: 'Aug 2025' })
    expect(foot('Taliyah')).toEqual({ games: '9 + 1 games', last: 'Oct 2026' })
  })

  it('names the box, and what was left out of it', () => {
    const { planner, nameOf, lineups, loki, saint, source } = setUp()
    expect(copy.groupCopy('unlit', loki, saint)).toBe('Which of these does Loki still have?')
    expect(copy.askedCopy(planner)).toBe('Played before Jan 23, 2026, in this data. They count only if you say so.')
    expect(copy.onceCopy(playedOnce(source).map(nameOf), loki, planner)).toBe(
      'Outside this list, Loki played these once since Jan 23, 2026, in this data: Vex, Locke, Cassiopeia.',
    )
    expect(lineups.them.name).toBe('LYON')
  })

  it('says what Azir would change before the answer, and what it changed after it', () => {
    const { idOf, lineups, said, see, series, who } = setUp()
    const azir = idOf('Azir')
    const open = copy.openInCopy(columnOf(see(series), azir), series, lineups, 'mid', who)
    expect(open).toBe('Open in all 5 games.')
    expect(copy.effectCopy(effectOf(series, lineups, 'mid', azir), false)).toBe('It would take Game 4 from 2 to 3, Game 5 from 1 to 2.')
    const both = said(['Azir', 'added'])
    expect(copy.countsCopy('Azir', gamesOpen(series, { side: 'us', role: 'mid' }, azir), 5)).toBe('Azir counts in all 5 games.')
    expect(copy.effectCopy(effectOf(series, both, 'mid', azir), true)).toBe('Game 4 goes from 2 to 3, Game 5 from 1 to 2.')
  })

  it('names who takes one, and that a pick after the turn does not take it away in that game', () => {
    const { idOf, lineups, see, series, who } = setUp()
    const says = (name: string) => copy.openInCopy(columnOf(see(series), idOf(name)), series, lineups, 'mid', who)
    expect(says('Corki')).toBe("Open in Games 1 to 3. Yeon picks it in Game 3, after Loki's turn.")
    expect(says('Taliyah')).toBe("Open in all 5 games. Saint picks it in Game 5, after Loki's turn.")
    expect(says('Akali')).toBe("Open in Games 1 to 4. LYON bans it in Game 2, after Loki's turn.")
  })

  it('has a calm title for a plan without an alert, and none that tells who will win', () => {
    const { planner, lineups, loki, see } = setUp()
    const blank = createSeries('bo5')
    const views = blank.games.map((_, game) => runway(blank, game, 'us', loki))
    expect(copy.isBlankSeries(blank)).toBe(true)
    expect(copy.calmCopy(views, true, planner.coverage)).toEqual({
      title: 'Nothing is planned for Mid yet.',
      detail: 'With nothing planned, every light is on.',
    })
    expect(copy.calmCopy(views, false, planner.coverage).title).toBe('Mid keeps 7 or more options in every game.')
    expect(see(blank).rows.map(({ runway: { options } }) => options)).toEqual([7, 7, 7, 7, 7])
    expect(lineups.us.name).toBe('Cloud9')
  })
})
