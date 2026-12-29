/** The exported match data for the tests that need it. Local only: git ignores it, and they are skipped without it. */
import { existsSync, readFileSync } from 'node:fs'
import type { Evidence, Planner } from '../data/planner.ts'
import type { Replays } from '../data/replay.ts'
import type { Lineups, Side } from './types.ts'

const file = (name: string) => new URL(`../../../derived/web/${name}`, import.meta.url)
const read = <T>(name: string) => JSON.parse(readFileSync(file(name), 'utf-8')) as T

export const HAS_REAL_DATA = existsSync(file('planner.json'))

export function realData() {
  const planner = read<Planner>('planner.json')
  const names = new Map(planner.champions.map(({ id, name }) => [id, name]))
  const ids = new Map(planner.champions.map(({ id, name }) => [name, id]))
  const at = (team: string) => planner.teams.findIndex(({ name }) => name === team)
  const teamsOf = (us: string, them: string): Record<Side, number> => ({ us: at(us), them: at(them) })
  return {
    planner,
    replays: read<Replays>('replay.json').series,
    /** Every game of the starters, by player and champion, as the app puts the three files together. */
    gamesOf: (playerId: string): Evidence[string] => {
      const all: Evidence[string] = {}
      for (const name of ['evidence.json', 'players-evidence.json', 'rest-evidence.json']) {
        for (const [champion, games] of Object.entries(read<Evidence>(name)[playerId] ?? {})) {
          all[champion] = [...(all[champion] ?? []), ...games]
        }
      }
      return all
    },
    nameOf: (id: string) => names.get(id) ?? `? ${id}`,
    idOf: (name: string) => ids.get(name)!,
    teamsOf,
    lineupsOf: (us: string, them: string): Lineups => {
      const teams = teamsOf(us, them)
      return { us: planner.teams[teams.us]!, them: planner.teams[teams.them]! }
    },
  }
}

export type RealData = ReturnType<typeof realData>
