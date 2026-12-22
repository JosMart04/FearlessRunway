import { describe, expect, it } from 'vitest'
import { examplePlanner as planner, idOf } from '../../data/example.ts'
import { examplePlayers } from '../../data/example-players.ts'
import { playersById } from '../../data/players.ts'
import { exampleSeries } from '../../engine/example.ts'
import { lineupsOf, planReducer, startPlan, wasErased, type Plan } from '../runway/plan.ts'
import { isOriginal, MAX_ADDED, MAX_LENGTH, read, write, type Known } from './saved.ts'

const known: Known = { planner, players: playersById(examplePlayers) }
const gnar = idOf('Gnar')
const series = exampleSeries(lineupsOf(planner.teams, startPlan().present))
/** A bit of everything: a series, a pool, a mark and a player in another team. */
const plan: Plan = {
  teams: { us: 1, them: 0 },
  series,
  example: series,
  crew: {
    seats: { 'Harbor:bot': 'example-copperly' },
    notes: {
      'example-quillon:top': [{ championId: gnar, change: 'added', marked: true }],
      'example-ternby:mid': [{ championId: idOf('Azir'), change: 'removed', marked: false }],
    },
  },
}
const text = write({ plan, game: 3 }, planner)
type File = Record<string, any>
const broken = (change: (file: File) => void) => {
  const file = JSON.parse(text) as File
  change(file)
  return read(JSON.stringify(file), known)
}

describe('what is saved', () => {
  it('comes back the same', () => {
    const back = read(text, known)
    expect(back).toEqual({ plan, game: 3, problems: [], doubles: [] })
    expect(back.plan.example).toBe(back.plan.series)
  })

  it('holds choices, never a statistic', () => {
    expect(text).not.toMatch(/games":\d|wins|rate|lastPlayed|median/)
  })

  it('is nothing at all until something changes', () => {
    expect(isOriginal(startPlan().present, planner)).toBe(true)
    expect(isOriginal(plan, planner)).toBe(false)
  })
})

describe('a champion without games in the data', () => {
  const kayle = 'no-games:kayle'
  const written: Plan = {
    ...startPlan().present,
    crew: { seats: {}, notes: { 'example-quillon:top': [{ championId: kayle, change: 'added', marked: false }] } },
  }
  const text = write({ plan: written, game: 0 }, planner)

  it('is saved like any other', () => {
    expect(read(text, known)).toMatchObject({ plan: written, game: 0, problems: [] })
  })

  it('is the same one, with its games, on the day the data has it', () => {
    const champions = planner.champions.map((one) => (one.id === kayle ? { id: 'a-grid-id', name: 'Kayle' } : one))
    const back = read(text, { ...known, planner: { ...planner, champions } })
    expect(back.problems).toEqual([])
    expect(back.plan.crew.notes['example-quillon:top']![0]!.championId).toBe('a-grid-id')
  })

  it('that nobody has heard of is refused', () => {
    expect(read(text.replaceAll(kayle, 'no-games:somebody'), known).problems).toEqual(['pools'])
  })
})

describe('what cannot be read leaves the original data', () => {
  it.each([
    ['cut in half', text.slice(0, 200), 'damaged'],
    ['not even text of ours', '[1, 2]', 'other-app'],
    ['another app', '{"app":"Other","version":1}', 'other-app'],
    ['another version', text.replace('"version":1', '"version":2'), 'version'],
    ['far too long', text + ' '.repeat(MAX_LENGTH), 'size'],
    ['a field more', text.replace('{"app"', '{"extra":1,"app"'), 'damaged'],
  ] as const)('%s', (_, bad, problem) => {
    expect(read(bad, known)).toEqual({ plan: startPlan().present, game: 0, problems: [problem], doubles: [] })
  })
})

describe('one bad part does not take the others with it', () => {
  it('a team that is gone takes its series, and leaves the pools', () => {
    const back = broken((file) => (file.matchup = ['Nobody', 'Summit']))
    expect(back.problems).toEqual(['matchup'])
    expect(back.plan).toMatchObject({ teams: { us: 0, them: 1 }, example: null, crew: plan.crew })
  })

  const pick = (file: File) => file.series.games[0].turns.findIndex(Boolean)
  it.each<[string, (file: File) => void]>([
    ['a champion nobody knows', (file) => (file.series.games[0].turns[pick(file)][0] = 'nobody')],
    ['a turn too many', (file) => file.series.games[0].turns.push(null)],
    ['a ban with a role', (file) => (file.series.games[0].turns[0] = [gnar, 'top'])],
    ['the same champion twice', (file) => (file.series.games[0].turns[1] = [file.series.games[0].turns[pick(file)][0], null])],
    ['three games in a series of five', (file) => (file.series.games.length = 3)],
    ['a game that does not exist', (file) => (file.series.open = 9)],
    ['a format nobody plays', (file) => (file.series.format = 'bo9')],
  ])('series: %s', (_, change) => {
    const back = broken(change)
    expect(back.problems).toEqual(['series'])
    expect(back.plan.series).toEqual(startPlan().present.series)
    expect(back.plan.crew).toEqual(plan.crew)
  })

  it.each<[string, (file: File) => void]>([
    ['a player nobody knows', (file) => (file.lineups['Harbor:bot'] = 'nobody')],
    ['a spot that does not exist', (file) => (file.lineups['Harbor:coach'] = 'example-copperly')],
    ['a list instead of spots', (file) => (file.lineups = [])],
  ])('lineups: %s', (_, change) => {
    const back = broken(change)
    expect(back.problems).toEqual(['lineups'])
    expect(back.plan.crew).toEqual({ seats: {}, notes: plan.crew.notes })
  })

  it('lineups: somebody in two spots is named, and settled only when asked', () => {
    const twice = text.replace('example-copperly', 'example-cindral')
    const back = read(twice, known)
    expect(back.problems).toEqual(['two-spots'])
    expect(back.doubles).toEqual([{ person: 'example-cindral', spots: ['Harbor:bot', 'Summit:bot'] }])
    expect(back.plan.crew.seats).toEqual({})
    const swapped = read(twice, known, { swap: true })
    expect(swapped.problems).toEqual([])
    expect(swapped.plan.crew.seats).toEqual({ 'Harbor:bot': 'example-cindral', 'Summit:bot': 'example-ferrowe' })
  })

  const quillon = 'example-quillon:top'
  it.each<[string, (file: File) => void]>([
    ['HTML instead of a champion', (file) => (file.pools[quillon] = [['<img src=x onerror=alert(1)>', 'added', false]])],
    ['HTML instead of a player', (file) => (file.pools['<b>x</b>:top'] = [[gnar, 'added', false]])],
    ['a change this app does not make', (file) => (file.pools[quillon][0][1] = 'erased')],
    ['games for a champion of the coach', (file) => file.pools[quillon][0].push(12)],
    ['the same champion twice', (file) => file.pools[quillon].push(file.pools[quillon][0])],
    ['a note that says nothing', (file) => (file.pools[quillon] = [[gnar, null, false]])],
    ['more champions than allowed', (file) => {
      const many = planner.champions.slice(0, MAX_ADDED + 1)
      file.pools[quillon] = many.map(({ id }) => [id, 'added', false])
    }],
  ])('pools: %s', (_, change) => {
    const back = broken(change)
    expect(back.problems).toEqual(['pools'])
    expect(back.plan.crew).toEqual({ seats: plan.crew.seats, notes: {} })
  })

  it('a key that would reach into every object is only a wrong name', () => {
    const bad = text.replace('"pools":{', `"pools":{"__proto__":[["${gnar}","added",false]],`)
    expect(read(bad, known).problems).toEqual(['pools'])
    expect(({} as File)['change']).toBeUndefined()
  })
})

describe('three different ways of starting over', () => {
  const reduce = planReducer(planner.teams, known.players)
  const history = startPlan(plan)

  it('Reset series clears picks and bans only', () => {
    const { present } = reduce(history, { type: 'reset-series' })
    expect(present.series.games.every((game) => game.slots.every((slot) => slot === null))).toBe(true)
    expect([present.crew, present.teams]).toEqual([plan.crew, plan.teams])
  })

  it('a new matchup and three games keep the pools and lineups too', () => {
    for (const action of [{ type: 'team', side: 'us', index: 0 }, { type: 'format', format: 'bo3' }] as const) {
      expect(reduce(history, action).present.crew).toBe(plan.crew)
    }
  })

  it('back to the original data takes everything, and Undo brings it back', () => {
    const erased = reduce(history, { type: 'original' })
    expect(isOriginal(erased.present, planner)).toBe(true)
    expect(wasErased(erased)).toBe(true)
    const undone = reduce(erased, { type: 'undo' })
    expect(undone.present).toBe(plan)
    expect(wasErased(undone)).toBe(false)
  })

  it('the example also takes what the coach added, after what has been played', () => {
    const written = { ...startPlan().present, crew: { ...plan.crew, seats: {} } }
    const { present } = reduce(startPlan(written), { type: 'example' })
    const tops = present.series.games.map((game) =>
      game.slots.find((slot, turn) => slot?.role === 'top' && slot.championId === gnar && turn >= 0),
    )
    expect(tops.filter(Boolean)).toHaveLength(1)
  })
})
