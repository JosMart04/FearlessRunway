import { describe, expect, it } from 'vitest'
import { applyNotes, type Note } from './crew.ts'
import { TURNS } from './draft.ts'
import { exampleSeries } from './example.ts'
import { lineups, play, starter } from './fixtures.ts'
import { cellsOf, effectOf, gamesOpen, GROUPS, isOpenAtTurn, oneRole, type OneRole } from './one-role.ts'
import { HAS_REAL_DATA, realData } from './real-data.ts'
import { seriesToLoad } from './real-opponent.ts'
import { runway, starterOf } from './runway.ts'
import { createSeries, withGame, type Series } from './series.ts'
import { ROLES, SIDES, type Lineups, type RecordLight, type Role, type Starter } from './types.ts'
import { unlitOf, type Unlit } from './unlit.ts'

const nameOf = (id: string) => id
const old = (...ids: string[]) =>
  ids.map((championId): Unlit => ({ championId, before: [['2025-05-01', 'Cup', 1], ['2025-04-01', 'Cup', 1]], since: [] }))
const written = (who: Starter, ...notes: [string, Note['change']][]) =>
  applyNotes(who as Starter<RecordLight>, notes.map(([championId, change]) => ({ championId, change, marked: false })))
const seen = (series: Series, both: Lineups, unlit: Unlit[] = [], orderBy?: Series) =>
  oneRole({ series, lineups: both, role: 'mid', unlit, nameOf, orderBy })
const columnsOf = ({ groups }: OneRole) =>
  Object.fromEntries(GROUPS.map((id) => [id, groups[id].map(({ championId }) => championId).join('')]))
/** Lit lamps of our player in each game, in every group that is not only of the opponent. */
const lit = ({ groups, rows }: OneRole) =>
  rows.map((_, game) =>
    GROUPS.flatMap((id) => groups[id]).filter(({ side, cells }) => side === 'us' && cells[game]!.counts).length,
  )
const options = (view: OneRole) => view.rows.map(({ runway: { options: count } }) => count)

/** Always the same numbers for the same seed. */
function dice(seed: number) {
  let state = seed
  return (below: number) => {
    state = (state * 1103515245 + 12345) % 2147483648
    return Math.floor((state / 2147483648) * below)
  }
}
/** Any plan at all: turns left empty, picks that no longer hold and champions from outside the pools. */
function anySeries(roll: (below: number) => number, champions: readonly string[]): Series {
  let series = createSeries(roll(4) === 0 ? 'bo3' : 'bo5')
  series.games.forEach((draft, game) => {
    const inDraft = new Set<string>()
    const roles = { first: [...ROLES], second: [...ROLES] }
    const slots = TURNS.map(({ kind, first }) => {
      const championId = champions[roll(champions.length)]!
      const left = first ? roles.first : roles.second
      if (roll(3) === 0 || inDraft.has(championId)) return null
      inDraft.add(championId)
      return { championId, role: kind === 'ban' ? null : left.splice(roll(left.length), 1)[0]! }
    })
    series = withGame(series, game, { ...draft, firstPick: roll(2) === 0 ? 'us' : 'them', slots })
  })
  return series
}

describe('the lamps of a player', () => {
  const both = lineups({ mid: 'ABCDEF', bot: 'BXY' }, { mid: 'ABMN', top: 'C' })

  it('are its options in every game, whatever the plan is', () => {
    const roll = dice(20261229)
    const pool = written(starter('mid', 'ABCDEF'), ['F', 'removed'], ['P', 'added'], ['Q', 'practice'], ['Z', 'added'])
    const mixed = { ...both, us: { ...both.us, starters: both.us.starters.with(2, pool) } }
    for (let run = 0; run < 400; run++) {
      const series = anySeries(roll, [...'ABCDEFMNPQRSTUVXYZabcdefgh'])
      for (const teams of [both, mixed]) {
        const view = seen(series, teams, old('P', 'Q', 'R'))
        expect(lit(view)).toEqual(options(view))
        // And for the opponent, with the lamps seen from their turn.
        const theirs = starterOf(teams, 'them', 'mid')
        const count = series.games.map(
          (_, game) => theirs.lights.filter(({ championId }) => cellsOf(series, { side: 'them', role: 'mid' }, championId, true)[game]!.counts).length,
        )
        expect(count).toEqual(series.games.map((_, game) => runway(series, game, 'them', theirs).options))
        const all = GROUPS.flatMap((id) => view.groups[id].map(({ championId }) => championId))
        expect(new Set(all).size).toBe(all.length)
      }
    }
  })

  it('stay lit when somebody takes the champion after the turn, and not before it', () => {
    // We pick first in Game 1: our mid goes before their picks, and after their first bans.
    const series = play([
      [1, 'them', 'ban', 'A'],
      [1, 'us', 'pick', 'D', 'mid'],
      [1, 'them', 'pick', 'B', 'mid'],
      [1, 'us', 'pick', 'C', 'bot'],
    ])
    const at = (id: string) => cellsOf(series, { side: 'us', role: 'mid' }, id, true)[0]
    expect(at('A')).toEqual({ kind: 'banned', side: 'them', counts: false })
    expect(at('B')).toEqual({ kind: 'taken', side: 'them', role: 'mid', counts: true })
    expect(at('C')).toEqual({ kind: 'taken', side: 'us', role: 'bot', counts: true })
    expect(at('D')).toEqual({ kind: 'own', counts: true })
    expect(at('E')).toEqual({ kind: 'open', counts: true })
    expect(cellsOf(series, { side: 'us', role: 'mid' }, 'D', true).slice(1)).toEqual(Array(4).fill({ kind: 'gone', game: 0, counts: false }))
    expect(gamesOpen(series, { side: 'us', role: 'mid' }, 'B')).toEqual([0])
    // Without a pick of ours in the game, everything in its draft counts as before.
    const none = play([[1, 'them', 'pick', 'B', 'mid']])
    expect(isOpenAtTurn(none, 0, { side: 'us', role: 'mid' }, 'B')).toBe(false)
  })

  it('never count a pick from outside the pool, nor an unlit one that nobody answered', () => {
    const series = play([[1, 'us', 'pick', 'P', 'mid'], [2, 'us', 'pick', 'W', 'mid'], [3, 'them', 'pick', 'K', 'mid']])
    const view = seen(series, both, old('P'))
    expect(view.groups.unlit[0]!.cells[0]).toEqual({ kind: 'own', counts: false })
    expect(view.rows.map(({ outside }) => [outside.us, outside.them])).toEqual([
      [null, null], ['W', null], [null, 'K'], [null, null], [null, null],
    ])
  })
})

describe('the groups', () => {
  const both = lineups({ mid: 'ABCD' }, { mid: 'ABMNP' })

  it('tell whose comfort pick each one is, and leave the unlit ones apart', () => {
    expect(columnsOf(seen(createSeries(), both, old('P', 'Q')))).toEqual({ them: 'NM', both: 'AB', us: 'CD', yours: '', unlit: 'PQ' })
  })

  it('keep an answer where it was, and move no column', () => {
    const series = exampleSeries(both)
    const answered = {
      ...both,
      us: { ...both.us, starters: both.us.starters.with(2, written(both.us.starters[2]!, ['Q', 'added'], ['P', 'practice'])) },
    }
    const [before, after] = [seen(series, both, old('P', 'Q')), seen(series, answered, old('P', 'Q'))]
    expect(columnsOf(after)).toEqual(columnsOf(before))
    expect(after.groups.unlit.map(({ answer }) => answer)).toEqual(['practice', 'added'])
    expect(after.rows.map(({ answered: count }) => count)).toEqual(
      after.rows.map(({ game }) => ['P', 'Q'].filter((id) => isOpenAtTurn(series, game, { side: 'us', role: 'mid' }, id)).length),
    )
  })

  it('put apart what is there only because the coach says so, whoever it is for', () => {
    const teams = {
      us: { ...both.us, starters: both.us.starters.with(2, written(both.us.starters[2]!, ['X', 'added'], ['M', 'practice'])) },
      them: { ...both.them, starters: both.them.starters.with(2, written(both.them.starters[2]!, ['Y', 'added'], ['C', 'added'])) },
    }
    const view = seen(createSeries(), teams)
    // M is of the opponent on record, and the coach wants ours to learn it: it counts for ours. C is still only ours.
    expect(columnsOf(view)).toEqual({ them: 'PN', both: 'AB', us: 'CD', yours: 'YXM', unlit: '' })
    expect(view.groups.yours.map(({ side, answer }) => [side, answer])).toEqual([['them', 'added'], ['us', 'added'], ['us', 'practice']])
    expect(lit(view)).toEqual(options(view))
  })

  it('go by the game that spends each one, by the series that is about to come when nothing is planned', () => {
    const series = play([
      [1, 'us', 'pick', 'D', 'mid'],
      [2, 'them', 'pick', 'A', 'mid'],
      [2, 'us', 'pick', 'C', 'mid'],
      [4, 'them', 'pick', 'N', 'mid'],
    ])
    const loaded = columnsOf(seen(series, both))
    expect(loaded).toEqual({ them: 'PMN', both: 'AB', us: 'DC', yours: '', unlit: '' })
    expect(columnsOf(seen(createSeries(), both, [], series))).toEqual(loaded)
  })

  it('count what both share by the record, and only when both are known', () => {
    expect(seen(createSeries(), both).shared).toEqual({ ours: 4, both: 2 })
    const edited = { ...both, us: { ...both.us, starters: both.us.starters.with(2, written(both.us.starters[2]!, ['A', 'removed'], ['N', 'added'])) } }
    expect(seen(createSeries(), edited).shared).toEqual({ ours: 4, both: 2 })
    expect(seen(createSeries(), lineups({ mid: 'AB' })).shared).toBeNull()
  })
})

describe.skipIf(!HAS_REAL_DATA)('Loki against Saint, with the match data', () => {
  const data = HAS_REAL_DATA ? realData() : null!
  const both = () => data.lineupsOf('Cloud9', 'LYON')
  const unlitFor = (one: Starter) =>
    unlitOf({ starter: one, games: data.gamesOf(one.playerId ?? ''), firstDay: '2026-01-23', nameOf: data.nameOf })
  const seriesOf = () => exampleSeries(both(), 'bo5', seriesToLoad(data.replays, data.teamsOf('Cloud9', 'LYON'), both()))
  const withNotes = (...names: string[]): Lineups => {
    const { us, them } = both()
    const notes = names.map((name, index) => [data.idOf(name), index % 2 ? 'practice' : 'added'] as [string, Note['change']])
    return { us: { ...us, starters: us.starters.with(2, written(us.starters[2]!, ...notes)) }, them }
  }
  const view = (teams = both(), role: Role = 'mid') =>
    oneRole({ series: seriesOf(), lineups: teams, role, unlit: unlitFor(starterOf(both(), 'us', role)), nameOf: data.nameOf })

  it('draws the columns of the plan, in order', () => {
    const named = Object.fromEntries(GROUPS.map((id) => [id, view().groups[id].map(({ championId }) => data.nameOf(championId))]))
    expect(named).toEqual({
      them: ['LeBlanc', 'Locke', 'Cassiopeia', 'Anivia'],
      both: ['Orianna', 'Yone', 'Ryze', 'Sylas', 'Akali', 'Aurora'],
      us: ['Syndra'],
      yours: [],
      unlit: ['Azir', 'Taliyah', 'Hwei', 'Corki', 'Viktor', 'Ahri'],
    })
    expect(view().shared).toEqual({ ours: 7, both: 6 })
  })

  it('counts 6, 6, 4, 2 and 1, and what each answer changes', () => {
    const said = (...names: string[]) => options(view(withNotes(...names)))
    expect(said()).toEqual([6, 6, 4, 2, 1])
    for (const name of ['Azir', 'Taliyah', 'Hwei', 'Viktor', 'Ahri']) expect(said(name), name).toEqual([7, 7, 5, 3, 2])
    expect(said('Corki')).toEqual([7, 7, 5, 2, 1])
    for (const name of ['Viktor', 'Hwei', 'Taliyah', 'Ahri']) expect(said('Azir', name), name).toEqual([8, 8, 6, 4, 3])
    expect(said('Azir', 'Corki')).toEqual([8, 8, 6, 3, 2])
    const id = data.idOf('Azir')
    expect(effectOf(seriesOf(), both(), 'mid', id).map(({ from, to }) => [from, to])).toEqual([[6, 7], [6, 7], [4, 5], [2, 3], [1, 2]])
    // The same with the answer given, and after another one it starts from what that one left.
    expect(effectOf(seriesOf(), withNotes('Azir'), 'mid', id)).toEqual(effectOf(seriesOf(), both(), 'mid', id))
    expect(effectOf(seriesOf(), withNotes('Hwei'), 'mid', id).map(({ from }) => from)).toEqual([7, 7, 5, 3, 2])
  })

  it('has one meaning of what counts in a game: the runway, the unlit ones, the view and the rule of the double count', () => {
    const series = seriesOf()
    const expected: Record<string, number[]> = { Corki: [0, 1, 2], Senna: [0, 1], Poppy: [0, 1, 2, 3] }
    let rows = 0
    for (const one of both().us.starters) {
      const who = { side: 'us', role: one.role } as const
      const { groups } = view(both(), one.role)
      for (const { championId, cells } of groups.unlit) {
        const open = gamesOpen(series, who, championId)
        expect(open, data.nameOf(championId)).toEqual(expected[data.nameOf(championId)] ?? [0, 1, 2, 3, 4])
        // Turned on, its lamp is lit in those games, and the runway counts one more.
        const plus = written(one, [championId, 'added'])
        const more = series.games.flatMap((_, game) =>
          runway(series, game, 'us', plus).options > runway(series, game, 'us', one).options ? [game] : [],
        )
        expect(more).toEqual(open)
        expect(cells.every(({ counts }) => !counts)).toBe(true)
        rows++
      }
    }
    expect(rows).toBe(16)
  })

  it('has the lamps of every runway of both teams, in the five games', () => {
    const series = seriesOf()
    for (const role of ROLES) expect(lit(view(both(), role)), role).toEqual(options(view(both(), role)))
    for (const side of SIDES) {
      for (const one of both()[side].starters) {
        const count = series.games.map(
          (_, game) => one.lights.filter(({ championId }) => cellsOf(series, { side, role: one.role }, championId, true)[game]!.counts).length,
        )
        expect(count).toEqual(series.games.map((_, game) => runway(series, game, side, one).options))
      }
    }
  })
})
