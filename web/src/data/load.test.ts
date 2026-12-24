import { describe, expect, it } from 'vitest'
import { recordOf } from '../engine/runway.ts'
import { exampleReplayGames, exampleReplays } from './example-replay.ts'
import { exampleScout } from './example-scout.ts'
import { exampleVision } from './example-vision.ts'
import { exampleEvidence, examplePlanner, idOf } from './example.ts'
import { DamagedDataError, loadDataset } from './load.ts'
import { isPlanner } from './planner.ts'

const answer = (body: string, status = 200, type = 'application/json') =>
  (() =>
    Promise.resolve(
      new Response(body, { status, headers: { 'content-type': type } }),
    )) as typeof fetch

const PAGE = '<!doctype html>\n<html lang="en"></html>'

describe('without match data', () => {
  it.each([
    ['a 404, as a static host answers', answer('Not found', 404, 'text/plain')],
    ['index.html with status 200, as Vite answers', answer(PAGE, 200, 'text/html')],
    ['a page without its content type', answer(PAGE, 200, '')],
  ])('shows the invented example: %s', async (_, get) => {
    const dataset = await loadDataset(get)
    expect(dataset.invented).toBe(true)
    expect(dataset.planner).toBe(examplePlanner)
  })
})

describe('with a file that cannot be used', () => {
  it.each([
    ['cut in half', answer('{"schema":1,"teams":[')],
    ['another shape', answer('{"schema":2}')],
    ['an empty file', answer('')],
    ['a server error', answer('oops', 500, 'text/plain')],
  ])('reports it instead of showing the example: %s', async (_, get) => {
    await expect(loadDataset(get)).rejects.toThrow(DamagedDataError)
  })
})

describe('the data of Scout', () => {
  const files = (scout: unknown, vision: unknown) =>
    ((address: string) => {
      const name = address.split('/').pop()
      const body = name === 'planner.json' ? examplePlanner : name === 'scout.json' ? scout : vision
      return body === null ? answer('', 404)('') : answer(JSON.stringify(body))('')
    }) as typeof fetch

  it('comes from its own files, or from the example', async () => {
    const real = await loadDataset(files(exampleScout, exampleVision))
    expect(await real.loadScout()).toEqual(exampleScout)
    expect(await real.loadVision()).toEqual(exampleVision)
    const example = await loadDataset(answer('', 404))
    expect(await example.loadScout()).toBe(exampleScout)
    expect(await example.loadVision()).toBe(exampleVision)
  })

  it('is not used when it is missing or belongs to other teams', async () => {
    const other = { ...exampleScout, teams: exampleScout.teams.toReversed() }
    for (const [scout, vision] of [[null, null], [other, { ...exampleVision, teams: [] }]]) {
      const dataset = await loadDataset(files(scout, vision))
      await expect(dataset.loadScout()).rejects.toThrow(DamagedDataError)
      await expect(dataset.loadVision()).rejects.toThrow(DamagedDataError)
    }
  })
})

describe('the data of Replay', () => {
  const files = (bodies: Record<string, unknown>, asked: string[] = []) =>
    ((address: string) => {
      const name = address.split('/').pop()!
      asked.push(name)
      const body = { 'planner.json': examplePlanner, ...bodies }[name]
      return body === undefined ? answer('', 404)('') : answer(JSON.stringify(body))('')
    }) as typeof fetch

  it('is not asked for before the screen opens, and then only once', async () => {
    const asked: string[] = []
    const bodies = { 'replay.json': exampleReplays, 'replay-evidence.json': exampleReplayGames }
    const dataset = await loadDataset(files(bodies, asked))
    expect(asked).toEqual(['planner.json'])
    expect(await dataset.loadReplays()).toEqual(exampleReplays)
    await dataset.loadReplays()
    expect(await dataset.loadReplayGames()).toEqual(exampleReplayGames)
    expect(asked).toEqual(['planner.json', 'replay.json', 'replay-evidence.json'])
  })

  it('is not used when it is missing or a draft is not whole', async () => {
    const short = structuredClone(exampleReplays)
    short.series[0]!.games[0]!.turns.pop()
    for (const bodies of [{}, { 'replay.json': short }, { 'replay.json': { ...exampleReplays, series: [] } }]) {
      await expect((await loadDataset(files(bodies))).loadReplays()).rejects.toThrow(DamagedDataError)
    }
  })

  it('backs every light with its games, all before the day of the series', () => {
    exampleReplays.series.forEach(({ day, teams }, index) => {
      for (const { playerId, windowGames, lights } of teams.flatMap((team) => team.starters)) {
        expect(windowGames).toBeGreaterThanOrEqual(examplePlanner.minimumGames)
        for (const light of lights) {
          const games = exampleReplayGames[index]![playerId!]![light.championId]!
          expect(games).toHaveLength(light.games)
          expect(games.every(([played]) => played < day)).toBe(true)
        }
      }
    })
  })
})

describe('every game of one player', () => {
  const game = (day: string) => [day, 'Example Cup 2029', 1]
  const files = (bodies: Record<string, unknown>) =>
    ((address: string) => {
      const body = { 'planner.json': examplePlanner, ...bodies }[address.split('/').pop()!]
      return body === undefined ? answer('', 404)('') : answer(JSON.stringify(body))('')
    }) as typeof fetch
  const bodies = {
    'evidence.json': { 'example-ternby': { a: [game('2029-12-01')] } },
    'players-evidence.json': { 'example-otterby': { a: [game('2029-12-02')] }, 'example-brindle': { c: [game('2029-12-03')] } },
    'rest-evidence.json': { 'example-ternby': { a: [game('2028-05-01')], b: [game('2029-11-01')] }, 'example-otterby': { a: [game('2028-05-02')] } },
  }

  it('puts together what the three files have, newest first, and counts none twice', async () => {
    const { loadOwnGames, loadGames } = await loadDataset(files(bodies))
    expect(await loadOwnGames('example-ternby')).toEqual({
      isWhole: true,
      games: { a: [game('2029-12-01'), game('2028-05-01')], b: [game('2029-11-01')] },
    })
    // In another role than the usual one, the games of the year are in the file of everybody else.
    expect((await loadOwnGames('example-otterby')).games).toEqual({ a: [game('2029-12-02'), game('2028-05-02')] })
    // The light still counts the games of the year alone.
    expect(await loadGames('example-ternby', 'a')).toEqual([game('2029-12-01')])
  })

  it('says that it is not whole for somebody who is not in the lineups', async () => {
    const { loadOwnGames } = await loadDataset(files(bodies))
    expect(await loadOwnGames('example-brindle')).toEqual({ isWhole: false, games: { c: [game('2029-12-03')] } })
  })

  it('fails when the file did not come: that is not a player without games', async () => {
    const { 'rest-evidence.json': _, ...others } = bodies
    await expect((await loadDataset(files(others))).loadOwnGames('example-ternby')).rejects.toThrow(DamagedDataError)
  })

  it('is there for the invented teams too, with older games only of who has them', async () => {
    const { loadOwnGames } = await loadDataset(answer('', 404))
    const { games } = await loadOwnGames('example-ternby')
    expect(games[idOf('Ryze')]!.map(([day]) => day)).toEqual(['2029-08-18', '2028-10-07', '2028-06-10'])
  })
})

it('uses the match data when it is there', async () => {
  const dataset = await loadDataset(answer(JSON.stringify(examplePlanner)))
  expect(dataset.invented).toBe(false)
  expect(dataset.planner).toEqual(examplePlanner)
})

describe('the invented example', () => {
  const starters = examplePlanner.teams.flatMap((team) => team.starters)

  it('has the shape of the real file', () => {
    expect(isPlanner(examplePlanner)).toBe(true)
  })

  it('shows every kind of record a clone may need to see', () => {
    expect(new Set(starters.map(recordOf))).toEqual(
      new Set(['known', 'small-sample', 'no-games', 'new-role']),
    )
  })

  it('backs every light with its games, inside the window', () => {
    for (const { playerId, lights } of starters) {
      for (const light of lights) {
        const games = exampleEvidence[playerId!]![light.championId]!
        expect(games).toHaveLength(light.games)
        expect(games[0]![0]).toBe(light.lastPlayed)
        expect(games.at(-1)![0] > '2029-01-20').toBe(true)
      }
    }
  })
})
