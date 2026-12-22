import { isPlanner, type Evidence, type Planner } from './planner.ts'
import { isScout, type Scout } from './scout.ts'
import { isVision, type Vision } from './vision.ts'

export interface Dataset {
  planner: Planner
  /** Invented teams and numbers, shown when there is no match data. */
  invented: boolean
  loadEvidence: () => Promise<Evidence>
  /** Only the Scout screen needs it, so nothing asks for it before that screen opens. */
  loadScout: () => Promise<Scout>
  /** Asked for when the map opens. */
  loadVision: () => Promise<Vision>
}

/** The file is there, but it cannot be used. */
export class DamagedDataError extends Error {}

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
    return {
      planner: examplePlanner,
      invented: true,
      loadEvidence: () => Promise.resolve(exampleEvidence),
      loadScout: async () => (await import('./example-scout.ts')).exampleScout,
      loadVision: async () => (await import('./example-vision.ts')).exampleVision,
    }
  }
  if (!isPlanner(planner)) throw new DamagedDataError('The file does not have the expected shape')
  const names = planner.teams.map((team) => team.name)
  return {
    planner,
    invented: false,
    loadEvidence: async () => ((await readJson(await get(url('evidence.json')))) ?? {}) as Evidence,
    loadScout: async () => {
      const scout = await readJson(await get(url('scout.json')))
      if (!isScout(scout, names)) throw new DamagedDataError('The report does not match the teams')
      return scout
    },
    loadVision: async () => {
      const vision = await readJson(await get(url('vision.json')))
      if (!isVision(vision, names)) throw new DamagedDataError('The map does not match the teams')
      return vision
    },
  }
}
