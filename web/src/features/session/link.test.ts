import { existsSync, readFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { examplePlanner as planner, idOf } from '../../data/example.ts'
import { examplePlayers } from '../../data/example-players.ts'
import type { Planner } from '../../data/planner.ts'
import { playersById, type Players } from '../../data/players.ts'
import type { Crew } from '../../engine/crew.ts'
import { startPlan } from '../runway/plan.ts'
import { dice, EXTREME, fullPlan, REALISTIC, WRITTEN, type Size } from './fixtures.ts'
import { fromLink, isPlanLink, LONG_LINK, MAX_CODE, toLink } from './link.ts'
import { MAX_LENGTH, read, write } from './saved.ts'

const PAGE = 'https://fearlessrunway.vercel.app/'
const known = { planner, players: playersById(examplePlayers) }
const hashOf = (address: string) => address.slice(address.indexOf('#'))

async function linkOf(text: string, list: Planner = planner): Promise<string> {
  const link = await toLink(text, list, PAGE)
  if (!('address' in link)) throw new Error(link.problem)
  return link.address
}
/** A link of ours with whatever inside. */
const forged = (packed: unknown) => `#plan=1.${deflateSync(typeof packed === 'string' ? packed : JSON.stringify(packed)).toString('base64url')}`

const plan = fullPlan(planner, examplePlayers, REALISTIC, 1)
const text = write({ plan, game: 3 }, planner)

afterEach(() => vi.unstubAllGlobals())

describe('a plan in a link', () => {
  it('comes back letter by letter, and reads as the same plan', async () => {
    const link = await linkOf(text)
    expect(link).toMatch(/^https:\/\/fearlessrunway\.vercel\.app\/#plan=1\.[\w-]+$/)
    expect(isPlanLink(hashOf(link))).toBe(true)
    expect(await fromLink(hashOf(link), planner)).toEqual({ text })
    expect(read(text, known)).toEqual({ plan, game: 3, problems: [], doubles: [] })
  })

  it('also with one plan, with nothing planned, and with a champion that has no games in this data', async () => {
    const kayle: Crew = { seats: {}, notes: { 'example-quillon:top': [{ championId: 'no-games:kayle', change: 'added', marked: true }] } }
    const { twin: _, notes: __, ...alone } = plan
    for (const one of [alone, startPlan().present, { ...startPlan().present, crew: kayle }]) {
      const written = write({ plan: one, game: 0 }, planner)
      expect(await fromLink(hashOf(await linkOf(written)), planner)).toEqual({ text: written })
    }
  })

  it('carries what is to practice, in the same kind of link', async () => {
    const crew: Crew = { seats: {}, notes: { 'example-ternby:mid': [{ championId: idOf('Ryze'), change: 'practice', marked: false }] } }
    const written = write({ plan: { ...plan, crew }, game: 0 }, planner)
    const link = await linkOf(written)
    expect(link).toContain('#plan=1.')
    const back = await fromLink(hashOf(link), planner)
    expect(back).toEqual({ text: written })
    expect(read((back as { text: string }).text, known)).toMatchObject({ plan: { crew }, problems: [] })
  })

  it('leaves the notes of the staff as they are, with the names and IDs of champions in them', async () => {
    const { present } = startPlan()
    for (const notes of [WRITTEN, 'Ahri', idOf('Ahri'), '["Ahri",null]', '[["Ahri","added",false]]']) {
      const written = write({ plan: { ...present, notes }, game: 0 }, planner)
      const back = await fromLink(hashOf(await linkOf(written)), planner)
      expect(back).toEqual({ text: written })
      expect(read((back as { text: string }).text, known).plan.notes).toBe(notes)
    }
  })

  it('goes by ID in what is saved in the browser and in the file', () => {
    const { series, pools } = JSON.parse(text)
    const ids = new Set(planner.champions.map(({ id }) => id))
    expect(series.games.flatMap(({ turns }: any) => turns).every(([id]: any) => ids.has(id))).toBe(true)
    expect(Object.values(pools).flat().every(([id]: any) => ids.has(id))).toBe(true)
  })

  it('is not any other address', () => {
    for (const hash of ['', '#', '#plan', '#scout', '#first-selection', '#staff-sheet', '#planner=1']) {
      expect(isPlanLink(hash)).toBe(false)
    }
  })
})

describe('the names of the champions', () => {
  const REAL = new URL('../../../../derived/web/planner.json', import.meta.url)
  const game = JSON.parse(readFileSync(new URL('../../../../config/champions.json', import.meta.url), 'utf-8')) as { names: string[] }
  const lists: [string, string[]][] = [
    ['of the game', game.names],
    ['with the invented teams', planner.champions.map(({ name }) => name)],
  ]
  if (existsSync(REAL)) lists.push(['with the real ones', (JSON.parse(readFileSync(REAL, 'utf-8')) as Planner).champions.map(({ name }) => name)])
  it.each(lists)('%s are all different', (_, names) => {
    expect(names.length).toBeGreaterThan(50)
    expect(new Set(names).size).toBe(names.length)
  })

  const packed = (name: unknown) => {
    const file = JSON.parse(write({ plan: startPlan().present, game: 0 }, planner))
    file.series.games[0].turns[0] = [name, null]
    return forged(file)
  }
  it('open only when they are exactly one of the list, and nothing similar is tried', async () => {
    expect(await fromLink(packed('Ahri'), planner)).toHaveProperty('text')
    for (const name of ['ahri', 'Ahri ', 'Ahr', 'Somebody', '', idOf('Ahri'), 7, null, ['Ahri'], '__proto__']) {
      expect(await fromLink(packed(name), planner), String(name)).toEqual({ problem: 'damaged' })
    }
  })

  it('that are twice in the list are nobody', async () => {
    const twice = { ...planner, champions: [...planner.champions, { ...planner.champions[0]!, id: 'another', name: 'Ahri' }] }
    expect(await fromLink(packed('Ahri'), twice)).toEqual({ problem: 'damaged' })
    expect(await fromLink(packed('Azir'), twice)).toHaveProperty('text')
  })
})

describe('a link that is not right', () => {
  it('never opens another plan, whatever letter is wrong and wherever it is cut', async () => {
    const hash = hashOf(await linkOf(text))
    const wrong = [`${hash}x`, `${hash}.`, `${hash})`, `${hash} and more`, hash.replace('1.', '1.='), '#plan=', '#plan=1.', '#plan=1', '#plan=%%%']
    for (let at = '#plan=1.'.length; at < hash.length; at += 3) {
      wrong.push(hash.slice(0, at), hash.slice(0, at) + (hash[at] === 'A' ? 'B' : 'A') + hash.slice(at + 1))
    }
    for (const one of wrong) {
      const back = await fromLink(one, planner)
      // The last letter can carry bits that nobody reads.
      if ('text' in back) expect(back.text, one.slice(-12)).toBe(text)
      else expect(back.problem).toBe('damaged')
    }
    expect(wrong.length).toBeGreaterThan(1000)
  })

  it('of another version says so, before looking inside', async () => {
    const hash = hashOf(await linkOf(text))
    for (const version of ['2', '10', '01']) {
      expect(await fromLink(hash.replace('=1.', `=${version}.`), planner)).toEqual({ problem: 'version' })
    }
  })

  it('with something else inside is refused here or by what reads every file', async () => {
    for (const inside of ['not JSON', [1, 2], { app: 'Other' }, null, 7, { series: { games: 'x' }, other: 3, pools: [] }]) {
      const back = await fromLink(forged(inside), planner)
      if ('text' in back) expect(read(back.text, known).problems).toHaveLength(1)
      else expect(back.problem).toBe('damaged')
    }
  })

  it('that is too long, or holds far more than it looks, is not even read', async () => {
    expect(await fromLink(`#plan=1.${'A'.repeat(MAX_CODE + 1)}`, planner)).toEqual({ problem: 'size' })
    const bomb = forged(' '.repeat(MAX_LENGTH * 60))
    expect(bomb.length).toBeLessThan(MAX_CODE)
    expect(await fromLink(bomb, planner)).toEqual({ problem: 'size' })
  })
})

describe('when there cannot be a link', () => {
  it('a plan that is too much for one says so instead of making one that does not open', async () => {
    // No coach can write this much: the notes of the staff stop at 600 characters.
    const digits = dice(9)(Array.from({ length: 20_000 }, (_, index) => index)).join('')
    const file = { ...JSON.parse(text), notes: digits }
    expect(await toLink(JSON.stringify(file), planner, PAGE)).toEqual({ problem: 'size' })
  })

  it('a browser that cannot compress says so, when making it and when opening it', async () => {
    const hash = hashOf(await linkOf(text))
    vi.stubGlobal('CompressionStream', undefined)
    vi.stubGlobal('DecompressionStream', undefined)
    expect(await toLink(text, planner, PAGE)).toEqual({ problem: 'unsupported' })
    expect(await fromLink(hash, planner)).toEqual({ problem: 'unsupported' })
  })
})

const DATA = new URL('../../../../derived/web/', import.meta.url)
it.skipIf(!existsSync(DATA))('with the real teams, the largest plan of a coach fits, and one series fits in any chat', async () => {
  const load = <T>(file: string) => JSON.parse(readFileSync(new URL(file, DATA), 'utf-8')) as T
  const real = load<Planner>('planner.json')
  const players = load<Players>('players.json')
  const longest = async (size: Size) => {
    let most = 0
    for (let seed = 1; seed <= 25; seed++) {
      const written = write({ plan: fullPlan(real, players, size, seed), game: 4 }, real)
      const link = await linkOf(written, real)
      expect(await fromLink(hashOf(link), real)).toEqual({ text: written })
      expect(read(written, { planner: real, players: playersById(players) }).problems).toEqual([])
      most = Math.max(most, link.length)
    }
    return most
  }
  const one = await longest({ ...REALISTIC, plans: 1, added: [2, 3], seats: 0 })
  const two = await longest(REALISTIC)
  const extreme = await longest(EXTREME)
  console.log(`Longest links: one series ${one}, two plans ${two}, everything ${extreme}`)
  expect(one).toBeLessThan(LONG_LINK)
  expect(two).toBeLessThan(MAX_CODE / 2)
  expect(extreme).toBeLessThan(MAX_CODE / 2)
})
