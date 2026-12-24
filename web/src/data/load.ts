import { isGhost, type Ghost } from './ghost.ts'
import { isPlanner, startersOf, type Evidence, type PlayedGame, type Planner } from './planner.ts'
import { isPlayers, type Players } from './players.ts'
import { isReplays, type ReplayEvidence, type Replays } from './replay.ts'
import { isScout, type Scout } from './scout.ts'
import { isVision, type Vision } from './vision.ts'

export interface Dataset {
  planner: Planner
  /** Invented teams and numbers, shown when there is no match data. */
  invented: boolean
  /** The games behind a comfort champion of a player, newest first. */
  loadGames: (playerId: string, championId: string) => Promise<PlayedGame[]>
  /** Every game of a player, on any champion, for what they could practice. Asked for when their panel opens. */
  loadOwnGames: (playerId: string) => Promise<OwnGames>
  /** Everybody else in the dataset. Lineups and Scout need it, and a saved lineup with one of them. */
  loadPlayers: () => Promise<Players>
  /** Scout and the sheet of the staff need it, and Runway for the bans of the opponent, after its lights. */
  loadScout: () => Promise<Scout>
  /** Asked for when the map opens. */
  loadVision: () => Promise<Vision>
  /** Real series, for the Replay screen. */
  loadReplays: () => Promise<Replays>
  /** The games behind the lights of each one, asked for with the first light. */
  loadReplayGames: () => Promise<ReplayEvidence>
  /** What pros picked in each role, asked for when Ghost Draft is turned on. */
  loadGhost: () => Promise<Ghost>
}

/** Every game of one player that is here, by champion and newest first. */
export interface OwnGames {
  games: Record<string, PlayedGame[]>
  /** Only of the players of the lineups. Of anybody else, only the games of their comfort picks are here. */
  isWhole: boolean
}

/** The file is there, but it cannot be used. */
export class DamagedDataError extends Error {}

/** Asks once, and again only after a failure. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let asked: Promise<T> | null = null
  return () =>
    (asked ??= load().catch((error: unknown) => {
      asked = null
      throw error
    }))
}

/** The starters travel in one file, and the rest in another that few visits need. */
const gamesFrom =
  (starters: () => Promise<Evidence>, others: () => Promise<Evidence>): Dataset['loadGames'] =>
  async (playerId, championId) =>
    (await starters())[playerId]?.[championId] ?? (await others())[playerId]?.[championId] ?? []

/**
 * The comfort picks of the year are in the first two files, and every other game in the last one. No game is in
 * two of them, and the ones of the last file are older or of another champion.
 */
const ownGamesFrom =
  (planner: Planner, files: (() => Promise<Evidence>)[]): Dataset['loadOwnGames'] =>
  async (playerId) => {
    const games: OwnGames['games'] = {}
    for (const file of await Promise.all(files.map((load) => load()))) {
      for (const [championId, some] of Object.entries(file[playerId] ?? {})) {
        games[championId] = [...(games[championId] ?? []), ...some]
      }
    }
    return { games, isWhole: startersOf(planner).has(playerId) }
  }

const url = (file: string) => `${import.meta.env.BASE_URL}data/${file}`

/**
 * Reads a data file, or returns null when it does not exist.
 *
 * Vite answers a missing file with index.html and status 200, in dev and in preview, so the
 * status alone does not tell. A page instead of JSON also means that the file is missing.
 */
export async function readJson(response: Response): Promise<unknown> {
  if (response.status === 404) return null
  if (!response.ok) throw new DamagedDataError(`The server answered ${response.status}`)
  const text = await response.text()
  if (response.headers.get('content-type')?.includes('text/html') || /^\s*<!doctype html/i.test(text)) {
    return null
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new DamagedDataError('The file is not valid JSON')
  }
}

export async function loadDataset(get: typeof fetch = fetch): Promise<Dataset> {
  const planner = await readJson(await get(url('planner.json')))
  if (planner === null) {
    const { examplePlanner, exampleEvidence } = await import('./example.ts')
    const evidence = () => Promise.resolve(exampleEvidence)
    const others = async () => (await import('./example-players.ts')).exampleOthers
    const rest = async () => (await import('./example-players.ts')).exampleRest
    return {
      planner: examplePlanner,
      invented: true,
      loadGames: gamesFrom(evidence, others),
      loadOwnGames: ownGamesFrom(examplePlanner, [evidence, others, rest]),
      loadPlayers: async () => (await import('./example-players.ts')).examplePlayers,
      loadScout: async () => (await import('./example-scout.ts')).exampleScout,
      loadVision: async () => (await import('./example-vision.ts')).exampleVision,
      loadReplays: async () => (await import('./example-replay.ts')).exampleReplays,
      loadReplayGames: async () => (await import('./example-replay.ts')).exampleReplayGames,
      loadGhost: async () => (await import('./example-ghost.ts')).exampleGhost,
    }
  }
  if (!isPlanner(planner)) throw new DamagedDataError('The file does not have the expected shape')
  const names = planner.teams.map((team) => team.name)
  const evidence = (file: string) =>
    once(async () => ((await readJson(await get(url(file)))) ?? {}) as Evidence)
  const [starters, others] = [evidence('evidence.json'), evidence('players-evidence.json')]
  /** Without it nobody could tell a player without games from a file that did not come. */
  const rest = once(async () => {
    const games = await readJson(await get(url('rest-evidence.json')))
    if (typeof games !== 'object' || games === null) throw new DamagedDataError('The other games are not here')
    return games as Evidence
  })
  return {
    planner,
    invented: false,
    loadGames: gamesFrom(starters, others),
    loadOwnGames: ownGamesFrom(planner, [starters, others, rest]),
    loadPlayers: once(async () => {
      const players = await readJson(await get(url('players.json')))
      if (!isPlayers(players)) throw new DamagedDataError('The players do not have the expected shape')
      return players
    }),
    loadScout: once(async () => {
      const scout = await readJson(await get(url('scout.json')))
      if (!isScout(scout, names)) throw new DamagedDataError('The report does not match the teams')
      return scout
    }),
    loadVision: async () => {
      const vision = await readJson(await get(url('vision.json')))
      if (!isVision(vision, names)) throw new DamagedDataError('The map does not match the teams')
      return vision
    },
    loadReplays: once(async () => {
      const replays = await readJson(await get(url('replay.json')))
      if (!isReplays(replays)) throw new DamagedDataError('The replays do not have the expected shape')
      return replays
    }),
    loadGhost: once(async () => {
      const ghost = await readJson(await get(url('ghost.json')))
      if (!isGhost(ghost)) throw new DamagedDataError('The picks of the league do not have the expected shape')
      return ghost
    }),
    loadReplayGames: once(
      async () => ((await readJson(await get(url('replay-evidence.json')))) ?? []) as ReplayEvidence,
    ),
  }
}
