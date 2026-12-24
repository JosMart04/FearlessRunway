import { describe, expect, it } from 'vitest'
import { examplePlanner as planner, idOf } from '../../data/example.ts'
import { examplePlayers } from '../../data/example-players.ts'
import { playersById } from '../../data/players.ts'
import { editNotes, rosterOf, type Note } from '../../engine/crew.ts'
import { exampleSeries } from '../../engine/example.ts'
import { cannotAdd } from '../pool/copy.ts'
import { lineupsOf, planReducer, startPlan, wasErased, type Plan } from '../runway/plan.ts'
import { isOriginal, MAX_ADDED, MAX_LENGTH, NOTES, read, toNotes, write, type Known } from './saved.ts'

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

describe('the game on the screen', () => {
  const last = (back: ReturnType<typeof read>) => [back.problems, back.game, back.plan.series, back.plan.twin]

  it('is always one of the series: going to three games from Game 5 keeps the plan and the other one', () => {
    const reduce = planReducer(planner.teams, known.players)
    const two = reduce(startPlan(plan), { type: 'version', to: 'b' })
    const { present } = reduce(two, { type: 'format', format: 'bo3' })
    const written = write({ plan: present, game: 4 }, planner)
    expect((JSON.parse(written) as File).series.open).toBe(2)
    expect(last(read(written, known))).toEqual([[], 2, present.series, { ...present.twin, example: expect.anything() }])
  })

  it.each([5, 9, -1])('saved as %i by mistake opens the last game, and nothing is lost', (open) => {
    const back = broken((file) => (file.series.open = open))
    expect(back).toEqual({ plan, game: 4, problems: [], doubles: [] })
  })
})

describe('the most champions that can be added to one player', () => {
  const ternby = 'example-ternby:mid'
  const starterOf = (notes: readonly Note[]) =>
    rosterOf(planner.teams, { seats: {}, notes: { [ternby]: notes } }, null)[0]!.starters[2]!
  const added = (name: string): Note => ({ championId: idOf(name), change: 'added', marked: false })

  it('is counted the same when adding and when reading, also with one that the record has now', () => {
    // Orianna was added before the record had her: she shows as a comfort pick, and the note is still there.
    let notes: readonly Note[] = [added('Orianna')]
    for (const { id, name } of planner.champions) {
      const starter = starterOf(notes)
      if (starter.lights.some((light) => light.championId === id)) continue
      if (cannotAdd(starter, id, name) === null) notes = editNotes(notes, false, id, 'add')
    }
    expect(notes).toHaveLength(MAX_ADDED)
    const quillon = { 'example-quillon:top': [added('Gnar')] }
    const full = { ...plan, crew: { seats: {}, notes: { [ternby]: notes, ...quillon } } }
    const back = read(write({ plan: full, game: 0 }, planner), known)
    expect(back.problems).toEqual([])
    expect(back.plan.crew.notes).toEqual(full.crew.notes)
  })

  it('says why the list looks shorter than the limit', () => {
    const others = planner.champions.filter(({ id }) => !starterOf([]).lights.some((light) => light.championId === id))
    const notes = [added('Orianna'), ...others.slice(0, MAX_ADDED - 1).map(({ name }) => added(name))]
    expect(cannotAdd(starterOf(notes), idOf('Zyra'), 'Zyra')).toBe(
      '20 champions is the most you can add to one player. 1 of yours is in this data now, and still counts.',
    )
    expect(cannotAdd(starterOf(notes.slice(1)), idOf('Zyra'), 'Zyra')).toBeNull()
  })
})

describe('a champion to practice', () => {
  const ternby = 'example-ternby:mid'
  const note = (name: string, change: Note['change']): Note => ({ championId: idOf(name), change, marked: false })
  const withPool = (...notes: Note[]): Plan => ({ ...plan, crew: { ...plan.crew, notes: { ...plan.crew.notes, [ternby]: notes } } })
  const saved = (one: Plan) => write({ plan: one, game: 3 }, planner)

  it('comes back the same, in a version of its own', () => {
    const one = withPool(note('Ryze', 'practice'), note('Akali', 'added'))
    expect(JSON.parse(saved(one))).toMatchObject({ version: 3, pools: { [ternby]: [[idOf('Ryze'), 'practice', false], [idOf('Akali'), 'added', false]] } })
    expect(read(saved(one), known)).toEqual({ plan: one, game: 3, problems: [], doubles: [] })
    expect(isOriginal({ ...startPlan().present, crew: { seats: {}, notes: { [ternby]: [note('Ryze', 'practice')] } } }, planner)).toBe(false)
  })

  it('leaves the plans without any as they were, letter by letter, so the app of before still opens them', () => {
    expect(text).toMatch(/^{"app":"FearlessRunway","version":2,/)
    const back = read(text, known)
    expect(write({ plan: back.plan, game: back.game }, planner)).toBe(text)
    // Marked and taken off again: nothing of it is left.
    const notes = editNotes(editNotes([], false, idOf('Ryze'), 'practice'), false, idOf('Ryze'), 'remove')
    expect(notes).toEqual([])
  })

  it('is not taken in a file of the version of before, which never had one', () => {
    const forged = saved(withPool(note('Ryze', 'practice'))).replace('"version":3', '"version":2')
    expect(read(forged, known).problems).toEqual(['pools'])
  })

  it('counts for the limit of one player, and a mix of both kinds comes back whole', () => {
    const own = new Set(planner.teams[0]!.starters[2]!.lights.map(({ championId }) => championId))
    const free = planner.champions.filter(({ id }) => !own.has(id))
    const some = free
      .slice(0, MAX_ADDED)
      .map(({ id }, index): Note => ({ championId: id, change: index % 2 ? 'practice' : 'added', marked: false }))
    const more = free[MAX_ADDED]!
    const starterOf = (notes: readonly Note[]) => rosterOf(planner.teams, { seats: {}, notes: { [ternby]: notes } }, null)[0]!.starters[2]!
    expect(read(saved(withPool(...some)), known).problems).toEqual([])
    expect(cannotAdd(starterOf(some), more.id, more.name)).toBe('20 champions is the most you can add to one player.')
    expect(read(saved(withPool(...some, note(more.name, 'practice'))), known).problems).toEqual(['pools'])
    // One of them, written by hand: the player can take it now, and it was already counted.
    expect(cannotAdd(starterOf(some), some[1]!.championId, free[1]!.name)).toBeNull()
    const written = editNotes(some, false, some[1]!.championId, 'add')
    expect([written.length, written[1]!.change]).toEqual([MAX_ADDED, 'added'])
  })
})

describe('a champion without games in this data', () => {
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
    ['another version', text.replace('"version":2', '"version":4'), 'version'],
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
    ['a game that is not a whole number', (file) => (file.series.open = 1.5)],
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

describe('the staff notes and the second plan', () => {
  const other = exampleSeries(lineupsOf(planner.teams, startPlan().present), 'bo5')
  const both: Plan = {
    ...plan,
    notes: 'Ban Vi first.\nAsk Quillon about <b>Kayle</b> 👩‍💻',
    twin: { series: other, example: null, open: 'b' },
  }
  const saved = write({ plan: both, game: 1 }, planner)
  const damaged = (change: (file: File) => void) => {
    const file = JSON.parse(saved) as File
    change(file)
    return read(JSON.stringify(file), known)
  }

  it('come back the same, with the one that was open', () => {
    expect(read(saved, known)).toEqual({ plan: both, game: 1, problems: [], doubles: [] })
  })

  it('are missing in what the first version saved, which still opens whole', () => {
    const file = JSON.parse(text) as File
    for (const field of ['plan', 'other', 'notes']) delete file[field]
    const back = read(JSON.stringify({ ...file, version: 1 }), known)
    expect(back).toEqual({ plan, game: 3, problems: [], doubles: [] })
    // The fields of one version are not taken in the other.
    expect(read(JSON.stringify({ ...file, version: 2 }), known).problems).toEqual(['damaged'])
    expect(read(text.replace('"version":2', '"version":1'), known).problems).toEqual(['damaged'])
  })

  it.each<[string, unknown]>([
    ['too long', 'a'.repeat(NOTES.characters + 1)],
    ['too many lines', '\n'.repeat(NOTES.lines)],
    ['not text', { html: '<b>' }],
    ['a number', 7],
    ['nothing at all', null],
    ['a control character', 'one\u0007two'],
    ['text turned around', 'one \u202etwo'],
  ])('notes that are %s are left out, and the rest stays', (_, notes) => {
    const back = damaged((file) => (file.notes = notes))
    expect(back.problems).toEqual(['notes'])
    expect(back.plan.notes).toBeUndefined()
    expect([back.plan.series, back.plan.twin, back.plan.crew]).toEqual([both.series, both.twin, both.crew])
  })

  it.each<[string, (file: File) => void]>([
    ['of another format', (file) => (file.other = { ...file.other, format: 'bo3', games: file.other.games.slice(0, 3) })],
    ['with a champion nobody knows', (file) => (file.other.games[0].turns[6] = ['nobody', 'mid'])],
    ['that is open and is not there', (file) => (file.other = null)],
    ['with a name of its own', (file) => (file.plan = 'c')],
  ])('a second plan %s is left out, and the first one stays', (_, change) => {
    const back = damaged(change)
    expect(back.problems).toEqual(['other-plan'])
    expect(back.plan.twin).toBeUndefined()
    expect([back.plan.series, back.plan.notes]).toEqual([both.series, both.notes])
  })

  it('go with their matchup when its team is gone', () => {
    const back = damaged((file) => (file.matchup = ['Nobody', 'Summit']))
    expect(back.problems).toEqual(['matchup'])
    expect([back.plan.notes, back.plan.twin]).toEqual([undefined, undefined])
  })

  it('take what somebody pastes as plain text that fits', () => {
    expect(toNotes('one\r\ntwo\tthree\u0000\u202e')).toBe('one\ntwo three')
    expect(toNotes('x\n'.repeat(20)).split('\n')).toHaveLength(NOTES.lines)
    const long = toNotes('a'.repeat(NOTES.characters - 1) + '👍👍')
    expect(long).toBe('a'.repeat(NOTES.characters - 1))
    for (const any of ['', 'one', 'x\n'.repeat(20), long, '👩‍💻'.repeat(200)]) {
      const back = damaged((file) => (file.notes = toNotes(any)))
      expect(back.problems).toEqual([])
    }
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
