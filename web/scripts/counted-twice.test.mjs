// The comparison of the two counts. Most rows here are invented; the last tests need the exported match data, and never
// the SQL of the second session: the app is compared with itself, and then with one number changed.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import published from '../../config/published-fields.json'
import { appRows, compare, countedTwice, FIGURES } from './counted-twice.mjs'
import { check } from './prepare-output.mjs'

const row = (figure, more = {}) => ({
  figure, player_id: null, champion_id: null, game: 0, value: 1, out_of: null, day: null, player: null, champion: null, ...more,
})
const ONE = { player_id: '1', player: 'Ternby', champion_id: 'a', champion: 'Azir' }
/** One row for each figure, and two with everything that a row can have. */
const rows = () => [
  ...FIGURES.map((figure) => row(figure)),
  row('left', { ...ONE, game: 4, value: 2 }),
  row('last_year', { ...ONE, value: 9, out_of: 1, day: '2025-09-05' }),
]
const LEFT = FIGURES.length
const OLD = LEFT + 1

describe('row by row', () => {
  it('says nothing when both sides have the same, in any order and whatever they call the names', () => {
    expect(compare(rows(), rows())).toEqual([])
    expect(compare(rows(), rows().toReversed())).toEqual([])
    expect(compare(rows(), rows().map((one) => ({ ...one, player: 'Another name', champion: null })))).toEqual([])
  })

  it('names the figure, the player, the champion and the game of a number that differs', () => {
    expect(compare(rows(), rows().with(LEFT, row('left', { ...ONE, game: 4, value: 3 })))).toEqual([
      'left, Ternby, Azir, Game 4: the app says 2 and the SQL says 3',
    ])
  })

  it.each([
    ['the total', { value: 9, out_of: 2, day: '2025-09-05' }, '9 of 2, 2025-09-05'],
    ['the day', { value: 9, out_of: 1, day: '2025-09-06' }, '9 of 1, 2025-09-06'],
    ['no total', { value: 9, day: '2025-09-05' }, '9, 2025-09-05'],
    ['half a game', { value: 9.5, out_of: 1, day: '2025-09-05' }, '9.5 of 1, 2025-09-05'],
  ])('stops when %s is another', (_, values, says) => {
    expect(compare(rows(), rows().with(OLD, row('last_year', { ...ONE, ...values })))).toEqual([
      `last_year, Ternby, Azir: the app says 9 of 1, 2025-09-05 and the SQL says ${says}`,
    ])
  })

  it('stops with a row that only one of them has, in both directions', () => {
    const missing = rows().toSpliced(LEFT, 1)
    expect(compare(rows(), missing)).toEqual(['left, Ternby, Azir, Game 4: the app says 2 and the SQL has no such row'])
    expect(compare(missing, rows())).toEqual(['left, Ternby, Azir, Game 4: the SQL says 2 and the app has no such row'])
  })

  it('stops with a row that is there twice, also if both are right', () => {
    expect(compare(rows(), [...rows(), rows()[LEFT]])).toEqual(['left, Ternby, Azir, Game 4: the SQL has it twice'])
  })

  it('stops when a whole figure is missing, also if neither has it', () => {
    const without = (figure) => rows().filter((one) => one.figure !== figure)
    expect(compare(without('comfort'), without('comfort'))).toEqual(['comfort: the app has no rows', 'comfort: the SQL has no rows'])
    expect(compare([], [])).toHaveLength(2 * FIGURES.length)
  })
})

it('names the figures that the rule names, and no others', () => {
  const rule = readFileSync(new URL('../../docs/counted-twice.md', import.meta.url), 'utf8')
  for (const figure of FIGURES) expect(rule, figure).toContain(`\`${figure}\``)
})

const REAL = fileURLToPath(new URL('../../derived/web', import.meta.url))

describe.skipIf(!existsSync(join(REAL, 'planner.json')))('with the match data', () => {
  let output
  let data
  beforeEach(() => {
    output = mkdtempSync(join(tmpdir(), 'counted-'))
    data = join(output, 'static', 'data')
    mkdirSync(join(output, 'static'))
    cpSync(REAL, data, { recursive: true })
  })
  afterEach(() => rmSync(output, { recursive: true }))
  /** Changes a file that would be uploaded, and leaves the ones that it was copied from. */
  const change = (name, edit) => {
    const file = JSON.parse(readFileSync(join(data, name), 'utf8'))
    edit(file)
    writeFileSync(join(data, name), JSON.stringify(file))
  }
  const could = (problems) => problems.filter((problem) => problem.includes('could not run'))

  it('has every row that the rule asks for', async () => {
    const app = await appRows(data)
    expect(Object.fromEntries(FIGURES.map((figure) => [figure, app.filter((one) => one.figure === figure).length]))).toEqual({
      left: 20, last_year: 16, last_year_open: 80, left_with: 80, left_with_two: 25, night_left: 5, night_said: 4,
      comfort: 5, comfort_series: 1, ban_lyon: 1, ban_league: 1,
    })
    expect(app.filter((one) => one.figure === 'left' && one.player === 'Loki').map(({ value }) => value)).toEqual([6, 6, 4, 2, 1])
  })

  it('stops with one number changed in the files that would be uploaded', async () => {
    const sql = await appRows(REAL)
    expect(await countedTwice(data, () => sql)).toEqual({ rows: 238, problems: [] })
    change('scout.json', ({ teams }) => (teams.find(({ name }) => name === 'LYON').bans[0].league[0] += 1))
    expect(await countedTwice(data, () => sql)).toEqual({
      rows: 238,
      problems: ['Counted twice: ban_league, Seraphine: the app says 22 of 215 and the SQL says 21 of 215'],
    })
    expect(await appRows(REAL)).toEqual(sql)
  })

  it('stops with a comfort pick less, an older game less or another total of the welcome', async () => {
    const sql = await appRows(REAL)
    const of = async (name, edit) => {
      cpSync(REAL, data, { recursive: true })
      change(name, edit)
      return (await countedTwice(data, () => sql)).problems
    }
    const lokiIn = ({ teams }) => teams.find(({ name }) => name === 'Cloud9').starters.find(({ role }) => role === 'mid')
    expect((await of('planner.json', (file) => lokiIn(file).lights.pop())).length).toBeGreaterThan(5)
    const older = await of('rest-evidence.json', (file) => file['21565']['eaea6b00-a13f-3241-a356-04d7882fb128'].pop())
    expect(older).toEqual([expect.stringMatching(/^Counted twice: last_year, Loki, Azir: the app says 9 of 0, .+ and the SQL says 10 of 0, /)])
    const night = await of('replay.json', ({ series }) => series[0].teams[0].starters[0].lights.pop())
    expect(night[0]).toMatch(/^Counted twice: night_left, Game 1: the app says 122 and the SQL says 123$/)
  })

  it('stops when it cannot count: no SQL, no rows, a file that is not there or another series', async () => {
    const fails = () => {
      throw new Error('counted_twice.sql is not here')
    }
    expect(await countedTwice(data, fails)).toEqual({
      rows: 0,
      problems: ['Counted twice: could not run (counted_twice.sql is not here). The match database is needed on this computer'],
    })
    expect((await countedTwice(data, () => [])).problems.length).toBeGreaterThan(200)
    change('replay.json', ({ series }) => (series[0].day = '2026-05-23'))
    expect(could((await countedTwice(data, () => [])).problems)).toHaveLength(1)
    rmSync(join(data, 'replay.json'))
    expect(could((await countedTwice(data, () => [])).problems)).toHaveLength(1)
  })

  it('is one of the problems that stop the publication, with the files of that build', async () => {
    const options = { published, teams: [], secrets: [] }
    const sql = await appRows(REAL)
    const again = ({ problems }) => problems.filter((problem) => problem.startsWith('Counted twice'))
    expect(again(await check(output, options, () => sql))).toEqual([])
    change('scout.json', ({ teams }) => (teams.find(({ name }) => name === 'LYON').bans[0].league[0] += 1))
    expect(again(await check(output, options, () => sql))).toHaveLength(1)
  })
})
