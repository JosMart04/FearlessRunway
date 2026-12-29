import { describe, expect, it } from 'vitest'
import { exampleReplays } from '../data/example-replay.ts'
import { examplePlanner, idOf } from '../data/example.ts'
import type { Replay } from '../data/replay.ts'
import { slotsOf, TURNS, turnSide } from './draft.ts'
import { conflicts, countPlaced, setFirstPick, setFormat } from './editing.ts'
import { exampleSeries } from './example.ts'
import { headline } from './headline.ts'
import { HAS_REAL_DATA, realData } from './real-data.ts'
import {
  agreement,
  comesFrom,
  lostTurn,
  onlyTheyBan,
  pickerOf,
  realTurn,
  seriesOfOpponent,
  seriesToLoad,
  type Lost,
  type RealSeries,
} from './real-opponent.ts'
import { runway, starterOf } from './runway.ts'
import { clearSlot, createSeries, place, withGame, type Series } from './series.ts'
import { ROLES, type Lineups, type Role, type Side } from './types.ts'

const [harbor, summit] = examplePlanner.teams
const { series: replays } = exampleReplays
const teams = { us: 1, them: 0 }
const lineups: Lineups = { us: summit!, them: harbor! }
const real = seriesToLoad(replays, teams, lineups)!
const filled = exampleSeries(lineups, 'bo5', real)

const emptied = (series: Series, ...games: number[]) =>
  games.reduce((all, game) => withGame(all, game, { ...all.games[game]!, slots: TURNS.map(() => null) }), series)
const lostOf = (origin: RealSeries, series: Series) =>
  series.games.flatMap((_, game) =>
    TURNS.flatMap((__, slot): [number, number, Lost][] => {
      const lost = lostTurn(origin, series, game, slot)
      return lost ? [[game + 1, slot + 1, lost]] : []
    }),
  )
/** Another player in a spot, or nobody. */
const seated = (team: Lineups[Side], role: Role, playerId: string | null) => ({
  ...team,
  starters: team.starters.map((one) => (one.role === role ? { ...one, playerId } : one)),
})

describe('the series of an opponent', () => {
  it('is its longest one, and the latest of two as long', () => {
    expect(real).toMatchObject({ day: '2029-10-06', against: 'Lantern' })
    expect(real.games).toHaveLength(4)
    const later = { ...replays[2]!, day: '2029-11-01' }
    expect(seriesOfOpponent([...replays, later], teams)!.day).toBe('2029-11-01')
    expect(seriesOfOpponent([later, ...replays], teams)!.day).toBe('2029-11-01')
  })

  it('never gives its place to another one because our team was the one it played', () => {
    // The longest of Harbor is against team 7 now, and that is us: the final, one game shorter here, does not take over.
    const against = { ...replays[2]!, lineups: [7, 0] as [number, number] }
    const shorter = { ...replays[0]!, games: replays[0]!.games.slice(0, 3) }
    expect(seriesOfOpponent([shorter, against], { us: 7, them: 0 })).toBeNull()
    expect(seriesOfOpponent([shorter, against], { us: 1, them: 0 })).not.toBeNull()
  })

  it('is seen from our seat, whichever side that team was on', () => {
    const [us, them] = replays[2]!.teams
    const flip = (side: Side): Side => (side === 'us' ? 'them' : 'us')
    const mirrored: Replay = {
      ...replays[2]!,
      teams: [them, us],
      lineups: [0, null],
      games: replays[2]!.games.map((one) => ({ ...one, firstPick: flip(one.firstPick), winner: flip(one.winner) })),
    }
    expect(seriesOfOpponent([mirrored], teams)).toEqual(real)
  })

  it('fills a plan only with enough games and players, and none of them with us', () => {
    const load = (us: Lineups['us'], them: Lineups['them'], some = replays) => seriesToLoad(some, teams, { us, them })
    expect(load(summit!, harbor!)).not.toBeNull()
    // The invented matchup of always stays as it was.
    expect(seriesToLoad(replays, { us: 0, them: 1 }, { us: harbor!, them: summit! })).toBeNull()
    expect(load(seated(summit!, 'top', 'example-ternby'), harbor!)).toBeNull()
    expect(load(summit!, seated(harbor!, 'mid', 'somebody'))).toBeNull()
    expect(load(summit!, seated(harbor!, 'mid', null))).toBeNull()
    const short = { ...replays[2]!, games: replays[2]!.games.slice(0, 3) }
    expect(load(summit!, harbor!, [short])).toBeNull()
  })
})

describe('the example with a real series', () => {
  it('has what the opponent did in its own turns, and no ban of ours', () => {
    filled.games.slice(0, 4).forEach(({ firstPick, firstPickAssumed, slots }, game) => {
      expect(firstPick).toBe(real.games[game]!.firstPick)
      expect(firstPickAssumed).toBe(false)
      slots.forEach((placed, slot) => {
        if (turnSide(slot, firstPick) === 'us') return TURNS[slot]!.kind === 'ban' && expect(placed).toBeNull()
        const [championId, role] = real.games[game]!.turns[slot]!
        if (placed) expect(placed).toEqual({ championId, role })
      })
    })
    expect(conflicts(filled)).toEqual([])
    expect(onlyTheyBan(filled)).toBe(true)
  })

  it('leaves to the coach a game that was not played', () => {
    expect(countPlaced([filled.games[4]!])).toEqual({ pick: 0, ban: 0 })
    expect(filled.games[4]!.firstPickAssumed).toBe(true)
    expect(exampleSeries(lineups, 'bo3', real).games).toHaveLength(3)
  })

  it('leaves empty what no longer fits, and says why with the plan on the screen', () => {
    const said = lostOf(real, filled).map(([game, turn, { kind, championId, taken }]) => [
      game, turn, kind, championId.replace('example-', ''), taken.kind, taken.game + 1, taken.role,
    ])
    expect(said).toEqual([
      [2, 4, 'ban', 'ksante', 'pick', 1, 'top'],
      [2, 8, 'pick', 'sejuani', 'pick', 2, 'jungle'],
      [2, 9, 'pick', 'varus', 'pick', 1, 'bot'],
      [2, 12, 'pick', 'azir', 'pick', 1, 'mid'],
      [3, 19, 'pick', 'ornn', 'pick', 2, 'top'],
      [4, 12, 'pick', 'ahri', 'pick', 3, 'mid'],
      [4, 20, 'pick', 'rumble', 'pick', 4, 'top'],
    ])
    expect(agreement(filled, real)).toEqual({ same: 33, filled: 33, total: 40 })
  })

  it('is an empty turn like any other once nobody has that champion', () => {
    const slot = filled.games[0]!.slots.findIndex((placed) => placed?.championId === idOf('Varus'))
    const freed = clearSlot(filled, 0, slot)
    expect(lostTurn(real, freed, 1, 8)).toBeNull()
    // With a ban of ours on it in that game, it is said again.
    const ban = slotsOf('ban', 'us', freed.games[1]!.firstPick)[0]!
    const banned = place(freed, 1, ban, { championId: idOf('Varus'), role: null })
    expect(banned.ok && lostTurn(real, banned.series, 1, 8)).toMatchObject({
      taken: { kind: 'ban', side: 'us', game: 1, slot: ban },
    })
    // A turn that did fit and that the coach emptied says nothing either.
    expect(lostTurn(real, clearSlot(filled, 0, 6), 0, 6)).toBeNull()
  })

  it('is the same as always without one', () => {
    expect(exampleSeries(lineups, 'bo5', null)).toEqual(exampleSeries(lineups))
  })
})

describe('knowing that a plan comes from it', () => {
  it('goes by the place inside the team: who picks first moves nothing', () => {
    let series = filled
    for (const game of [0, 1, 2, 3]) {
      series = setFirstPick(series, game, series.games[game]!.firstPick === 'us' ? 'them' : 'us')
      expect(agreement(series, real)).toEqual({ same: 33, filled: 33, total: 40 })
    }
    const slot = slotsOf('pick', 'them', series.games[0]!.firstPick)[1]!
    expect(realTurn(real, 0, series.games[0]!, slot)?.[0]).toBe(series.games[0]!.slots[slot]!.championId)
  })

  it('holds with two games emptied, and from five games to three and back', () => {
    expect(comesFrom(filled, real)).toBe(true)
    expect(comesFrom(emptied(filled, 0, 1), real)).toBe(true)
    expect(comesFrom(setFormat(setFormat(filled, 'bo3'), 'bo5'), real)).toBe(true)
  })

  it('takes three turns, and more than half of what the opponent still does', () => {
    const only = (count: number) =>
      withGame(createSeries(), 0, {
        ...filled.games[0]!,
        slots: filled.games[0]!.slots.map((placed, slot) =>
          slotsOf('ban', 'them', 'them').slice(0, count).includes(slot) ? placed : null,
        ),
      })
    expect(comesFrom(only(2), real)).toBe(false)
    expect(comesFrom(only(3), real)).toBe(true)
    expect(comesFrom(createSeries(), real)).toBe(false)
    expect(comesFrom(exampleSeries(lineups), real)).toBe(false)
  })
})

describe('who made a pick', () => {
  const who = (role: Role, game = 0, series = filled, both = lineups) =>
    pickerOf(real, series, both, { game, side: 'them', role })

  it('is whoever played that day, only where it is not the player of now', () => {
    expect(who('top')).toEqual({ player: null, thatDay: 'Aldwin' })
    expect(who('support')).toEqual({ player: null, thatDay: 'Sorrel' })
    expect(who('mid')).toEqual({ player: 'Ternby', thatDay: null })
    // By ID, whoever sits there now.
    expect(who('mid', 0, filled, { ...lineups, them: seated(harbor!, 'mid', 'other') }).thatDay).toBe('Ternby')
  })

  it('is the player of now as soon as the coach changes it, and for what is not there', () => {
    const slot = filled.games[0]!.slots.findIndex((placed) => placed?.role === 'top' && placed.championId === idOf('Renekton'))
    const other = place(clearSlot(filled, 0, slot), 0, slot, { championId: idOf('Gwen'), role: 'top' })
    expect(other.ok && who('top', 0, other.series)).toEqual({ player: 'Quillon', thatDay: null })
    expect(who('top', 4)).toEqual({ player: 'Quillon', thatDay: null })
  })

  it('is nobody by name while the real series cannot be looked at, and always ours for us', () => {
    const at = { game: 0, side: 'them', role: 'top' } as const
    expect(pickerOf('unknown', filled, lineups, at)).toEqual({ player: null, thatDay: null })
    expect(pickerOf(null, filled, lineups, at)).toEqual({ player: 'Quillon', thatDay: null })
    expect(pickerOf('unknown', filled, lineups, { ...at, side: 'us' })).toEqual({ player: 'Basaltine', thatDay: null })
  })
})

describe.skipIf(!HAS_REAL_DATA)('with the match data', () => {
  const data = HAS_REAL_DATA ? realData() : null!
  const names = () => data.planner.teams.map(({ name }) => name)
  const pairs = () => names().flatMap((us) => names().flatMap((them) => (us === them ? [] : [[us, them] as const])))
  const load = (us: string, them: string) => seriesToLoad(data.replays, data.teamsOf(us, them), data.lineupsOf(us, them))
  const counts = (series: Series, both: Lineups, side: Side, role: Role) =>
    series.games.map((_, game) => runway(series, game, side, starterOf(both, side, role)))

  it('gives ten matchups, and for Cloud9 only LYON', () => {
    const found = pairs().filter(([us, them]) => load(us, them))
    expect(found.map((pair) => pair.join(' v '))).toEqual([
      'Cloud9 v LYON',
      'Shopify Rebellion v LYON',
      'Shopify Rebellion v Team Liquid',
      'Sentinels v LYON',
      'Sentinels v Team Liquid',
      'OpTic Gaming v Team Liquid',
      'Disguised v LYON',
      'Disguised v Team Liquid',
      'FlyQuest v LYON',
      'FlyQuest v Team Liquid',
    ])
  })

  it('gives the counts and the picks of Cloud9 against LYON', () => {
    const both = data.lineupsOf('Cloud9', 'LYON')
    const origin = load('Cloud9', 'LYON')!
    const series = exampleSeries(both, 'bo5', origin)
    const of = (role: Role) => counts(series, both, 'us', role)
    const said = (role: Role) => of(role).map(({ options, picked }) => [options, picked && data.nameOf(picked)])
    expect(said('mid')).toEqual([[6, 'Orianna'], [6, 'Ryze'], [4, 'Syndra'], [2, 'Akali'], [1, 'Aurora']])
    expect(said('jungle')).toEqual([[12, 'Vi'], [11, 'Sejuani'], [10, 'Jarvan IV'], [8, 'Poppy'], [6, 'Skarner']])
    expect(said('bot')).toEqual([[10, 'Xayah'], [9, 'Ashe'], [6, 'Corki'], [5, 'Ezreal'], [4, 'Lucian']])
    expect(said('support')).toEqual([[10, 'Rakan'], [8, 'Seraphine'], [7, 'Neeko'], [5, 'Rell'], [3, 'Milio']])
    expect(of('top').every(({ record, picked }) => record === 'no-games' && picked === null)).toBe(true)
    expect(headline(series, both)).toMatchObject({ kind: 'critical', game: 3, runway: { side: 'us', starter: { role: 'mid' } } })
    expect(series.games.map(({ slots }) => slots.filter(Boolean).length)).toEqual([14, 13, 12, 12, 11])
    expect(agreement(series, origin)).toEqual({ same: 42, filled: 42, total: 50 })
    expect(
      lostOf(origin, series).map(([game, , { kind, championId, taken }]) => [
        game, kind, data.nameOf(championId), taken.game + 1, taken.role,
      ]),
    ).toEqual([
      [2, 'pick', 'Sejuani', 2, 'jungle'],
      [3, 'ban', 'Seraphine', 2, 'support'],
      [3, 'ban', 'Xayah', 1, 'bot'],
      [4, 'ban', 'Seraphine', 2, 'support'],
      [4, 'ban', 'Neeko', 3, 'support'],
      [5, 'ban', 'Seraphine', 2, 'support'],
      [5, 'ban', 'Neeko', 3, 'support'],
      [5, 'pick', 'Poppy', 4, 'jungle'],
    ])
    const three = exampleSeries(both, 'bo3', origin)
    expect(counts(three, both, 'us', 'mid').map(({ options }) => options)).toEqual([6, 6, 4])
    expect(headline(three, both)).toMatchObject({ kind: 'low', game: 2 })
  })

  it('is known again in the ten, and never in what the rule invents', () => {
    for (const [us, them] of pairs()) {
      const both = data.lineupsOf(us, them)
      const known = seriesOfOpponent(data.replays, data.teamsOf(us, them))
      const origin = load(us, them)
      for (const format of ['bo3', 'bo5'] as const) {
        if (known) expect(comesFrom(exampleSeries(both, format), known), `${us} v ${them}`).toBe(false)
        if (!origin) continue
        const series = exampleSeries(both, format, origin)
        expect(comesFrom(series, known!)).toBe(true)
        expect(comesFrom(emptied(series, 0, 1), known!)).toBe(true)
        expect(comesFrom(setFormat(setFormat(series, 'bo3'), 'bo5'), known!)).toBe(true)
        expect(conflicts(series)).toEqual([])
      }
    }
  })

  it('never says that a pick is of who did not play that day', () => {
    for (const [us, them] of pairs()) {
      const origin = load(us, them)
      if (!origin) continue
      const both = data.lineupsOf(us, them)
      const series = exampleSeries(both, 'bo5', origin)
      for (const role of ROLES) {
        const now = starterOf(both, 'them', role)
        const isSame = now.playerId === origin.players[role].id
        counts(series, both, 'them', role).forEach(({ picked }, game) => {
          const { player, thatDay } = pickerOf(origin, series, both, { game, side: 'them', role })
          if (picked) expect([player, thatDay]).toEqual(isSame ? [now.player, null] : [null, origin.players[role].name])
        })
      }
    }
  })

  it('knows it by its turns when the lineups would not: Yeon and CoreJJ back in Team Liquid', () => {
    const both = data.lineupsOf('Cloud9', 'Team Liquid')
    const swap = (role: Role) => [starterOf(both, 'us', role), starterOf(both, 'them', role)] as const
    const seat = (side: Side) => ({
      ...both[side],
      starters: both[side].starters.map((one) =>
        one.role === 'bot' || one.role === 'support' ? swap(one.role)[side === 'us' ? 1 : 0] : one,
      ),
    })
    const moved: Lineups = { us: seat('us'), them: seat('them') }
    const at = data.teamsOf('Cloud9', 'Team Liquid')
    expect(seriesToLoad(data.replays, at, both)).toBeNull()
    const origin = seriesToLoad(data.replays, at, moved)!
    expect(comesFrom(exampleSeries(moved, 'bo5', origin), seriesOfOpponent(data.replays, at)!)).toBe(true)
  })
})
