import { describe, expect, it } from 'vitest'
import type { Player } from '../data/players.ts'
import {
  applyNotes,
  editNotes,
  inTwoSpots,
  noteKey,
  rosterOf,
  seatOfPerson,
  seatPerson,
  settleSeats,
  UNCHANGED,
  withNotes,
  type Edit,
  type Note,
} from './crew.ts'
import { chanceAt, type CurveRange } from './curve.ts'
import { painOf } from './decision.ts'
import { lineups, play, starter } from './fixtures.ts'
import { runway } from './runway.ts'
import { createSeries } from './series.ts'
import { squeezeOf } from './squeeze.ts'
import type { RecordLight, Role, Starter, Team } from './types.ts'

const curve: CurveRange[] = [
  ...[0, 1, 2, 3, 4, 5, 6].map((n) => ({ from: n, to: n, picks: 100, comfort: n * 10 })),
  { from: 7, to: null, picks: 200, comfort: 160 },
]
/** An invented pool of seven, as a mid would have, and a newcomer without a single game. */
const mid = starter('mid', 'ABCDEFG', { player: 'Mid' }) as Starter<RecordLight>
const rookie = starter('top', '', { player: 'Rookie', playerId: null, recordedGames: 0, windowGames: 0 }) as Starter<RecordLight>

/** Example champions, one per letter: nothing here is what a real player plays. */
const write = (who: Starter<RecordLight>, edits: [Edit, string][]) => {
  const record = new Set(who.lights.map((light) => light.championId))
  const notes = edits.reduce<readonly Note[]>(
    (list, [edit, id]) => editNotes(list, record.has(id), id, edit),
    [],
  )
  return applyNotes(who, notes)
}
const add = (...ids: string[]) => ids.map((id): [Edit, string] => ['add', id])
const at = (who: Starter, game = 0, series = createSeries()) => runway(series, game, 'us', who)

describe('a player without games and a list of the coach', () => {
  it('has as many options as champions were written, and the alert that goes with them', () => {
    const three = at(write(rookie, add('X', 'Y', 'Z')))
    expect(three).toMatchObject({ options: 3, level: 'low', record: 'no-games' })
    expect(three.lights.every((light) => light.added && light.games === null)).toBe(true)
    const six = at(write(rookie, add('U', 'V', 'W', 'X', 'Y', 'Z')))
    expect(six).toMatchObject({ options: 6, level: 'clear' })
  })

  it('runs out through the series like any other', () => {
    const six = write(rookie, add('U', 'V', 'W', 'X', 'Y', 'Z'))
    const series = play([...'UVWX'].map((id, game) => [game + 1, 'us', 'pick', id, 'top']))
    const views = [0, 1, 2, 3, 4].map((game) => at(six, game, series))
    expect(views.map((view) => view.options)).toEqual([6, 5, 4, 3, 2])
    expect(views.map((view) => view.level)).toEqual(['clear', 'clear', 'low', 'low', 'critical'])
  })
})

describe('a record that the coach changed', () => {
  it('counts what was added and leaves the record as it was', () => {
    const view = at(write(mid, add('X')))
    expect(view).toMatchObject({
      options: 8,
      recorded: { options: 7, left: 7 },
      changes: { added: 1, removed: 0 },
      level: 'clear',
    })
  })

  it('counts one fewer when a light is taken out, and the record still has seven', () => {
    const out = write(mid, [['remove', 'B']])
    expect(at(out)).toMatchObject({
      options: 6,
      recorded: { options: 7, left: 7 },
      changes: { added: 0, removed: 1 },
    })
    expect(out.removed).toEqual([mid.lights[1]])
  })

  it('tells when a note alone keeps the alert away', () => {
    const series = play([...'ABC'].map((id, game) => [game + 1, 'us', 'pick', id, 'mid']))
    const view = at(write(mid, add('X')), 3, series)
    expect(view).toMatchObject({ options: 5, level: 'clear', recorded: { options: 4 } })
  })

  it('gets a light back with its games, not as a new one', () => {
    const back = write(mid, [['remove', 'B'], ['add', 'B']])
    expect(back.lights).toEqual(mid.lights)
    expect(write(mid, [['remove', 'B'], ['mark', 'A'], ['unmark', 'A'], ['add', 'B']])).toEqual(mid)
  })

  it('changes no count with a mark', () => {
    const marked = at(write(mid, [['mark', 'A']]))
    expect(marked).toMatchObject({ options: 7, edited: false })
    expect(marked.lights[0]!.marked).toBe(true)
  })
})

describe('no note ever becomes a statistic', () => {
  const edits: [string, [Edit, string][]][] = [
    ['added', add('X', 'Y')],
    ['removed', [['remove', 'A'], ['remove', 'B'], ['remove', 'C']]],
    ['both', [...add('X'), ['remove', 'A'], ['mark', 'D']]],
  ]
  const series = play([
    [1, 'us', 'pick', 'D', 'jungle'],
    [2, 'them', 'ban', 'E'],
    [2, 'them', 'ban', 'X'],
  ])

  it.each(edits)('the curve speaks of the same count: %s', (_, list) => {
    const changed = write(mid, list)
    for (const game of [0, 1, 2]) {
      const plain = at(mid, game, series)
      const view = at(changed, game, series)
      expect(view.recorded).toEqual({ options: plain.options, left: plain.left })
      expect(chanceAt(curve, view.recorded.options)).toEqual(chanceAt(curve, plain.options))
      expect([changed.windowGames, changed.recordedGames]).toEqual([mid.windowGames, mid.recordedGames])
    }
  })

  it.each(edits)('a contested champion and a squeeze keep their percentages: %s', (_, list) => {
    const rivals = lineups({ mid: 'FG' }, { mid: 'ABCDEFG' })
    const changed = { ...rivals, them: { ...rivals.them, starters: rivals.them.starters.map((one) => (one.role === 'mid' ? { ...write(mid, list), role: 'mid' as Role } : one)) } }
    const before = painOf(createSeries(), rivals, 0, 'F', curve).losses.them[0]!
    const after = painOf(createSeries(), changed, 0, 'F', curve).losses.them[0]!
    expect([after.now, after.without, after.drop]).toEqual([before.now, before.without, before.drop])
    const [plain, edited] = [rivals, changed].map((one) => squeezeOf(createSeries(), one, 0, curve).runways[0]!)
    expect([edited!.now, edited!.without]).toEqual([plain!.now, plain!.without])
  })

  it('gives none to a champion that only the coach knows of', () => {
    const teams = lineups({ top: write(rookie, add('A', 'X', 'Y')) }, { mid: 'ABC' })
    const pain = painOf(createSeries(), teams, 0, 'A', curve)
    expect(pain.losses.us[0]).toMatchObject({ added: true, now: null, without: null, drop: null })
    expect(pain.hurtsMore).toBeNull()
  })
})

describe('squeeze with the pools of the coach', () => {
  it('no longer calls the cost unknown once the pool is written', () => {
    const empty = lineups({ top: rookie, jungle: 'J', mid: 'M', bot: 'B', support: 'S' }, { top: 'ABC' })
    expect(squeezeOf(createSeries(), empty, 0, curve).costUnknown.map((view) => view.starter.role)).toEqual(['top'])
    const filled = lineups(
      { top: write(rookie, add('A')), jungle: 'J', mid: 'M', bot: 'B', support: 'S' },
      { top: 'ABC' },
    )
    const report = squeezeOf(createSeries(), filled, 0, curve)
    expect(report.costUnknown).toEqual([])
    expect(report.runways[0]!.squeezes.find((one) => one.championId === 'A')!.costs).toEqual(['top'])
  })

  it('lists a rival that the coach wrote, without a percentage', () => {
    const teams = lineups({ mid: 'M' }, { support: write({ ...rookie, role: 'support' }, add('A', 'B')) })
    const report = squeezeOf(createSeries(), teams, 0, curve)
    expect(report.runways).toEqual([])
    expect(report.lists.map((one) => [one.runway.left, one.now])).toEqual([[2, null]])
    expect(report.unknown.map((view) => view.starter.role)).not.toContain('support')
  })
})

const alpha: Team<RecordLight> = { name: 'Alpha', starters: [rookie, { ...mid, playerId: '1', player: 'One' }] }
const beta: Team<RecordLight> = {
  name: 'Beta',
  starters: [
    { ...(starter('top', 'TU') as Starter<RecordLight>), playerId: '2', player: 'Two' },
    { ...(starter('mid', 'MN') as Starter<RecordLight>), playerId: '3', player: 'Three' },
  ],
}
const teams = [alpha, beta]
const player = (id: string, name: string, role: Role, pool: string): Player => ({
  id,
  name,
  role,
  team: 0,
  recordedGames: 40,
  windowGames: 30,
  lastPlayed: '2030-01-01',
  champions: [...pool].map((championId) => ({
    championId, games: 3, wins: [1, 3], lastPlayed: '2030-01-01', leagues: [0],
  })),
})
const players = new Map(
  [player('1', 'one', 'mid', 'ABCDEFG'), player('2', 'two', 'top', 'TU'), player('3', 'three', 'mid', 'MN'), player('9', 'Nine', 'mid', 'PQR')].map((one) => [one.id, one]),
)
const who = (crew = UNCHANGED) =>
  rosterOf(teams, crew, players).flatMap((team) => team.starters.map((one) => one.player))

describe('who plays in each spot', () => {
  it('is the projected lineup, untouched, until the coach changes it', () => {
    expect(rosterOf(teams, UNCHANGED, players)).toBe(teams)
    const crew = seatPerson(teams, UNCHANGED, 'Alpha:mid', '9')
    const [first, second] = rosterOf(teams, crew, players)
    expect(first!.starters[1]).toMatchObject({ player: 'Nine', changed: true, windowGames: 30 })
    expect(first!.starters[0]).toBe(rookie)
    expect(second!.starters).toEqual(beta.starters)
  })

  it('never has the same person twice: whoever was there takes the other spot', () => {
    const crew = seatPerson(teams, UNCHANGED, 'Alpha:mid', '3')
    expect(who(crew)).toEqual(['Rookie', 'Three', 'Two', 'One'])
    expect(inTwoSpots(teams, crew.seats)).toEqual([])
    // Also for somebody without a single game, who has no ID.
    const moved = seatPerson(teams, UNCHANGED, 'Beta:top', 'Alpha:top')
    expect(who(moved)).toEqual(['Two', 'One', 'Rookie', 'Three'])
    expect(seatOfPerson(teams, moved.seats, 'Alpha:top')).toBe('Beta:top')
  })

  it('leaves no trace when everybody is back', () => {
    const there = seatPerson(teams, UNCHANGED, 'Alpha:mid', '3')
    expect(seatPerson(teams, there, 'Alpha:mid', '1').seats).toEqual({})
  })

  it('starts empty in another role, with the record still there to read', () => {
    const [first] = rosterOf(teams, seatPerson(teams, UNCHANGED, 'Alpha:top', '9'), players)
    expect(first!.starters[0]).toMatchObject({ manualPool: true, recordedRole: 'mid', lights: [] })
  })

  it('finds a double that a file could bring, and settles it with a swap', () => {
    const seats = { 'Alpha:mid': '3' }
    expect(inTwoSpots(teams, seats)).toEqual([{ person: '3', spots: ['Alpha:mid', 'Beta:mid'] }])
    expect(settleSeats(teams, seats)).toEqual({ 'Alpha:mid': '3', 'Beta:mid': '1' })
    const twice = { 'Alpha:top': '9', 'Beta:mid': '9' }
    expect(inTwoSpots(teams, settleSeats(teams, twice))).toEqual([])
    expect(settleSeats(teams, twice)['Beta:mid']).toBe('9')
    // Lineups without a double stay as they are.
    const fine = { 'Alpha:mid': '3', 'Beta:mid': '1', 'Beta:top': '9' }
    expect(settleSeats(teams, fine)).toEqual(fine)
  })

  it('stays as projected while the players have not loaded', () => {
    const crew = seatPerson(teams, UNCHANGED, 'Alpha:mid', '9')
    expect(rosterOf(teams, crew, null)[0]!.starters[1]!.player).toBe('One')
  })
})

describe('notes belong to a person and a role', () => {
  const noted = withNotes(UNCHANGED, noteKey('Alpha:top', 'top'), [
    { championId: 'X', change: 'added', marked: false },
  ])

  it('and follow them to another team', () => {
    const moved = seatPerson(teams, noted, 'Beta:top', 'Alpha:top')
    const [first, second] = rosterOf(teams, moved, players)
    expect(second!.starters[0]!.lights.map((light) => light.championId)).toEqual(['X'])
    expect(first!.starters[0]!.lights.map((light) => light.championId)).toEqual(['T', 'U'])
  })

  it('but not to another role', () => {
    const moved = seatPerson(teams, noted, 'Beta:mid', 'Alpha:top')
    expect(rosterOf(teams, moved, players)[1]!.starters[1]!.lights).toEqual([])
  })

  it('and restoring one player leaves the others alone', () => {
    const both = withNotes(noted, noteKey('1', 'mid'), [{ championId: 'A', change: 'removed', marked: false }])
    expect(Object.keys(withNotes(both, noteKey('1', 'mid'), []).notes)).toEqual(['Alpha:top:top'])
  })
})
