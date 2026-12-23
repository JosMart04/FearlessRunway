import { describe, expect, it } from 'vitest'
import { chanceAt, type CurveRange } from './curve.ts'
import { apply, contested, costOf, likelyRole, mainAction, painOf } from './decision.ts'
import { lineups, play, starter } from './fixtures.ts'
import { createSeries, place } from './series.ts'

/** Invented curve: 10 points per light up to 5, flat from there. */
const curve: CurveRange[] = [
  ...[0, 1, 2, 3, 4].map((n) => ({ from: n, to: n, picks: 100, comfort: n * 10 })),
  { from: 5, to: null, picks: 200, comfort: 100 },
]

const teams = lineups({ mid: 'ABCD', top: 'QRSTUV' }, { mid: 'AXYZWV', support: 'AK' })

describe('curve', () => {
  it('finds the stretch, with its sample', () => {
    expect(chanceAt(curve, 3)).toEqual({ rate: 0.3, picks: 100 })
    expect(chanceAt(curve, 12)).toEqual({ rate: 0.5, picks: 200 })
  })

  it('says nothing without picks behind it', () => {
    expect(chanceAt([{ from: 0, to: null, picks: 0, comfort: 0 }], 3)).toBeNull()
  })
})

describe('cost before deciding', () => {
  const action = { kind: 'pick', side: 'us', championId: 'A', role: 'mid' } as const

  it('lists every runway that loses a light, in both teams and in every game left', () => {
    const costs = costOf(createSeries('bo3'), teams, 0, action)
    const summary = costs.map((c) => `${c.side} ${c.role} G${c.game + 1} ${c.from}>${c.to}`)
    expect(summary).toEqual([
      'us mid G2 4>3',
      'us mid G3 4>3',
      'them mid G1 6>5',
      'them mid G2 6>5',
      'them mid G3 6>5',
      'them support G1 2>1',
      'them support G2 2>1',
      'them support G3 2>1',
    ])
  })

  it('matches what happens after placing it', () => {
    const series = createSeries('bo3')
    const [cost] = costOf(series, teams, 0, action)
    const placed = apply(series, 0, action)
    expect(placed.ok && costOf(placed.series, teams, 0, action)).toEqual([])
    expect(cost!.to).toBe(3)
  })

  it('says when a runway changes level', () => {
    const low = lineups({ mid: 'ABCDE' })
    const [cost] = costOf(createSeries(), low, 0, action)
    expect(cost).toMatchObject({ from: 5, to: 4, levelBefore: 'clear', level: 'low' })
  })

  it('stays in the game when it is a ban', () => {
    const costs = costOf(createSeries(), teams, 1, { ...action, kind: 'ban', role: null })
    expect(new Set(costs.map((cost) => cost.game))).toEqual(new Set([1]))
  })

  it('refuses a sixth ban', () => {
    const full = play(['1', '2', '3', '4', '5'].map((id) => [1, 'us', 'ban', id]))
    expect(apply(full, 0, { ...action, kind: 'ban', role: null })).toEqual({
      ok: false,
      reason: 'draft-full',
    })
  })

  it('changes the pick of a role in the same turn', () => {
    const series = play([[1, 'us', 'pick', 'B', 'mid']])
    const changed = apply(series, 0, action)
    const turn = series.games[0]!.slots.findIndex(Boolean)
    expect(changed).toMatchObject({ ok: true, slot: turn })
    expect(changed.ok && changed.series.games[0]!.slots.filter(Boolean)).toHaveLength(1)
  })

  it('counts what a changed pick gives back as well', () => {
    const series = play([[1, 'us', 'pick', 'V', 'top']])
    const costs = costOf(series, teams, 0, { ...action, championId: 'A', role: 'top' })
    const inGame2 = costs.filter((cost) => cost.game === 1)
    expect(inGame2.map((c) => `${c.side} ${c.role} ${c.from}>${c.to}`)).toEqual([
      'us top 5>6',
      'us mid 4>3',
      'them support 2>1',
    ])
  })

  it('uses the turn the coach chose', () => {
    expect(apply(createSeries(), 0, { ...action, slot: 17 })).toMatchObject({ ok: true, slot: 17 })
  })
})

describe('a turn that is not the one of the action', () => {
  const refused = (reason: string) => ({ ok: false, reason })
  // Our team picks first: turns 0 and 1 are bans, ours and theirs, and turns 6 and 7 are picks.
  const pick = { kind: 'pick', side: 'us', championId: 'A', role: 'mid' } as const
  const ban = { kind: 'ban', side: 'us', championId: 'A', role: null } as const

  it('refuses a ban in the turn of a pick, and a pick in the turn of a ban', () => {
    expect(apply(createSeries(), 0, { ...ban, slot: 6 })).toEqual(refused('wrong-turn'))
    expect(apply(createSeries(), 0, { ...pick, slot: 0 })).toEqual(refused('wrong-turn'))
  })

  it('refuses the turn of the other team, whoever picks first', () => {
    expect(apply(createSeries(), 0, { ...ban, slot: 1 })).toEqual(refused('wrong-turn'))
    expect(apply(createSeries(), 0, { ...pick, slot: 7 })).toEqual(refused('wrong-turn'))
    // The other team picks first in Game 2, so the same turns change hands.
    expect(apply(createSeries(), 1, { ...ban, slot: 1 })).toMatchObject({ ok: true, slot: 1 })
    expect(apply(createSeries(), 1, { ...pick, slot: 6 })).toEqual(refused('wrong-turn'))
  })

  it.each([-1, 20, 1.5])('refuses turn %d, which no draft has', (slot) => {
    expect(apply(createSeries(), 0, { ...pick, slot })).toEqual(refused('wrong-turn'))
  })

  it('refuses a pick that nobody plays', () => {
    expect(apply(createSeries(), 0, { ...pick, role: null })).toEqual(refused('no-role'))
    expect(place(createSeries(), 0, 6, { championId: 'A', role: null })).toEqual(refused('no-role'))
  })

  it('has no cost to show', () => {
    expect(costOf(createSeries(), teams, 0, { ...ban, slot: 6 })).toEqual([])
  })
})

describe('contested champions', () => {
  it('are comfortable for both teams, in any role', () => {
    expect([...contested(teams)].toSorted()).toEqual(['A', 'V'])
  })

  it('hurt more the team that falls further down the curve', () => {
    // Our mid goes from 4 to 3 (10 points). Theirs: mid 6 to 5 (0) and support 2 to 1 (10).
    const even = painOf(createSeries(), teams, 0, 'A', curve)
    expect(even.hurtsMore).toBe('even')
    const banned = play([[1, 'us', 'ban', 'K']])
    // Their support only has A left: 1 to 0 is still 10 points.
    expect(painOf(banned, teams, 0, 'A', curve).losses.them).toHaveLength(2)
    const deeper = lineups({ mid: 'ABCD' }, { mid: 'AXYZWV' })
    expect(painOf(createSeries(), deeper, 0, 'A', curve).hurtsMore).toBe('us')
  })

  it('do not compare teams when one has too few games in this data', () => {
    const rookie = lineups({ mid: 'ABCD' }, { mid: starter('mid', 'AX', { windowGames: 6 }) })
    const pain = painOf(createSeries(), rookie, 0, 'A', curve)
    expect(pain.losses.them[0]!.drop).toBeNull()
    expect(pain.hurtsMore).toBeNull()
    // One player with games does not speak for a team mate without them.
    const mixed = lineups(
      { mid: 'ABCD' },
      { mid: 'AXYZ', top: starter('top', 'AB', { windowGames: 6 }) },
    )
    expect(painOf(createSeries(), mixed, 0, 'A', curve).total.them).toBeNull()
  })

  it('give the chance before and after, with the picks behind each one', () => {
    const [loss] = painOf(createSeries(), teams, 0, 'A', curve).losses.us
    expect(loss).toMatchObject({
      now: { rate: 0.4, picks: 100 },
      without: { rate: 0.3, picks: 100 },
    })
  })

  it('leave out a role that has already picked', () => {
    const series = play([[1, 'us', 'pick', 'B', 'mid']])
    const pain = painOf(series, teams, 0, 'A', curve)
    expect(pain.losses.us).toEqual([])
    expect(pain.total.us).toBe(0)
    // In the next game it has to pick again.
    expect(painOf(series, teams, 1, 'A', curve).losses.us).toHaveLength(1)
  })

  it('no longer hurt anyone once they are gone', () => {
    const series = play([[1, 'us', 'pick', 'A', 'mid']])
    expect(painOf(series, teams, 2, 'A', curve).losses).toEqual({ us: [], them: [] })
  })
})

describe('what the main button does', () => {
  // In Game 1 we pick first: turns 1 and 2 are bans, 7 is our pick, 8 and 9 are theirs.
  const [empty] = createSeries().games
  const ours = { championId: 'A', side: 'us', role: 'mid' } as const

  it('bans in the turn of a ban, for the team of the turn, wherever the light is', () => {
    expect(mainAction(empty!, 0, ours)).toEqual({ kind: 'ban', side: 'us', role: null, championId: 'A', slot: 0 })
    expect(mainAction(empty!, 1, ours)).toMatchObject({ kind: 'ban', side: 'them', slot: 1 })
    expect(mainAction(empty!, 0, { ...ours, role: null })).toMatchObject({ kind: 'ban', side: 'us' })
  })

  it('picks for the team and the player of the light, also in a turn of the other team', () => {
    expect(mainAction(empty!, 6, ours)).toMatchObject({ kind: 'pick', side: 'us', role: 'mid', slot: 6 })
    const after = play([[1, 'us', 'pick', 'Q', 'top']])
    const action = mainAction(after.games[0]!, 7, ours)
    expect(action).toMatchObject({ kind: 'pick', side: 'us', role: 'mid' })
    // Our next one is turn 10. Theirs, the one that waits, stays empty.
    expect(apply(after, 0, action)).toMatchObject({ ok: true, slot: 9 })
  })

  it('changes the pick of a player who already has one, in the same turn', () => {
    const after = play([[1, 'us', 'pick', 'B', 'mid']])
    for (const turn of [7, 9, null]) {
      expect(apply(after, 0, mainAction(after.games[0]!, turn, ours))).toMatchObject({ ok: true, slot: 6 })
    }
  })
})

describe('who would play a champion that nobody pressed on a runway', () => {
  const [empty] = createSeries().games
  const pros = (...picks: number[]) => ({ picks })

  it('is the player who has it, and a free one before one who has picked', () => {
    const both = lineups({ mid: 'AB', support: 'AK' })
    expect(likelyRole(empty!, both, 'us', 'A', pros(9, 0, 0, 0, 0))).toBe('mid')
    const after = play([[1, 'us', 'pick', 'B', 'mid']])
    expect(likelyRole(after.games[0]!, both, 'us', 'A')).toBe('support')
  })

  it('is the free role where pros pick it most when nobody has it', () => {
    const seraphine = pros(0, 0, 0, 2, 79)
    expect(likelyRole(empty!, teams, 'us', 'M', seraphine)).toBe('support')
    const after = play([[1, 'us', 'pick', 'N', 'support']])
    expect(likelyRole(after.games[0]!, teams, 'us', 'M', seraphine)).toBe('bot')
  })

  it('looks at every game in this data when the last year does not tell', () => {
    expect(likelyRole(empty!, teams, 'us', 'M', { picks: [1, 0, 1, 0, 0], allPicks: [2, 0, 5, 0, 0] })).toBe('mid')
    expect(likelyRole(empty!, teams, 'us', 'M', { allPicks: [0, 3, 0, 0, 0] })).toBe('jungle')
  })

  it('is nobody when there is nothing to go by, instead of the first role', () => {
    expect(likelyRole(empty!, teams, 'us', 'M')).toBeNull()
    expect(likelyRole(empty!, teams, 'us', 'M', pros(0, 0, 0, 0, 0))).toBeNull()
    const after = play([[1, 'us', 'pick', 'N', 'support']])
    expect(likelyRole(after.games[0]!, teams, 'us', 'M', pros(0, 0, 0, 0, 40))).toBeNull()
  })
})
