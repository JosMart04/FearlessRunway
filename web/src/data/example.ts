/**
 * Invented data for a clone without the match files. The champions exist; the teams, players,
 * events and every number are made up. It covers each kind of runway the app can show.
 */
import { NO_GAMES } from '../engine/champions.ts'
import type { CurveRange } from '../engine/curve.ts'
import { ROLES, type RecordLight, type Role, type Starter, type Team } from '../engine/types.ts'
import type { Evidence, PlayedGame, Planner } from './planner.ts'

const REFERENCE = '2030-01-20'
const DAY = 24 * 60 * 60 * 1000

/** Champions from the most recent to the least, as `Name games`. */
type Player = [name: string, pool: string, overrides?: Partial<Starter<RecordLight>>]

const TEAMS: Record<string, Record<Role, Player>> = {
  Harbor: {
    top: ['Quillon', '', { recordedGames: 0, recordedRole: null, windowGames: 0 }],
    jungle: [
      'Mosswick',
      'Vi 7, Sejuani 9, Jarvan IV 5, Trundle 4, Wukong 6, Nocturne 3, Lee Sin 4, Maokai 2, Viego 3, Poppy 2, Ivern 2',
    ],
    mid: ['Ternby', 'Orianna 8, Syndra 5, Azir 4, Ahri 6, Sylas 3, Viktor 2'],
    bot: ['Ferrowe', 'Jinx 6, Kai\'Sa 7, Ashe 4, Ezreal 5, Varus 3, Jhin 4, Xayah 2, Lucian 2, Sivir 2'],
    support: ['Junipry', 'Nautilus 6, Rell 5, Leona 7, Rakan 4, Alistar 3, Braum 2, Lulu 2, Karma 3'],
  },
  Summit: {
    top: ['Basaltine', 'K\'Sante 6, Gnar 5, Renekton 4, Jax 3, Ornn 4, Rumble 2, Aatrox 3'],
    jungle: [
      'Reedmoor',
      'Vi 3, Xin Zhao 2, Sejuani 2',
      { recordedGames: 9, windowGames: 9 },
    ],
    mid: [
      'Vespery',
      'Azir 7, Orianna 5, Ahri 4, Taliyah 6, Syndra 3, Galio 2, Viktor 3, Hwei 4, Corki 2, Yone 2',
    ],
    bot: ['Cindral', 'Kai\'Sa 5, Jinx 4, Varus 6, Ashe 3, Zeri 3, Aphelios 4, Caitlyn 2'],
    support: ['Otterby', '', { manualPool: true, recordedGames: 58, recordedRole: 'top', windowGames: 31 }],
  },
}

/** Champions nobody has as a comfort pick, so the search has something to find. */
const OTHERS = [
  'Akali', 'Bard', 'Camille', 'Cassiopeia', 'Draven', 'Fiora', 'Gragas', 'Gwen', 'Jayce', 'Kindred',
  'LeBlanc', 'Malphite', 'Milio', 'Neeko', 'Nidalee', 'Pantheon', 'Ryze', 'Senna', 'Tristana', 'Zyra',
]

/** Champions without a single game, even here: their ID is of our own. */
const UNPLAYED = ['Illaoi', 'Kayle', 'Teemo']

const CURVE: CurveRange[] = [
  ...[0, 20, 40, 50, 60, 70, 75].map((comfort, lights) => ({
    from: lights,
    to: lights,
    picks: 100,
    comfort,
  })),
  { from: 7, to: 8, picks: 200, comfort: 160 },
  { from: 9, to: 10, picks: 200, comfort: 170 },
  { from: 11, to: null, picks: 100, comfort: 90 },
]

export const idOf = (name: string) => `example-${name.toLowerCase().replaceAll(/[^a-z]/g, '')}`

const evidence: Evidence = {}
const names = new Set(OTHERS)

const dayBefore = (days: number, from: string) =>
  new Date(Date.parse(from) - days * DAY).toISOString().slice(0, 10)

/** The champions of a `Name games` list, with invented games behind each one, all before a day. */
export const playedFrom = (list: string, from = REFERENCE) =>
  list
    .split(', ')
    .filter(Boolean)
    .map((entry, index) => {
      const [, name, count] = /^(.*) (\d+)$/.exec(entry)!
      const games = Array.from({ length: Number(count) }, (_, i): PlayedGame => [
        dayBefore(40 + index * 6 + i * 25, from),
        'Example Cup 2029',
        1 + ((index + i) % 5),
      ])
      return { name: name!, championId: idOf(name!), games }
    })

function starterFrom(role: Role, [player, list, overrides]: Player): Starter<RecordLight> {
  const playerId = `example-${player.toLowerCase()}`
  const lights = playedFrom(list).map(({ name, championId, games }) => {
    names.add(name)
    ;(evidence[playerId] ??= {})[championId] = games
    return { championId, games: games.length, lastPlayed: games[0]![0] }
  })
  const comfort = lights.reduce((sum, light) => sum + light.games, 0)
  return {
    role,
    player,
    playerId,
    manualPool: false,
    recordedGames: comfort + 20,
    recordedRole: role,
    windowGames: comfort + 6,
    lights,
    ...overrides,
  }
}

const teams: Team<RecordLight>[] = Object.entries(TEAMS).map(([name, players]) => ({
  name,
  starters: ROLES.map((role) => starterFrom(role, players[role])),
}))

export const exampleEvidence = evidence

export const examplePlanner: Planner = {
  schema: 1,
  referenceDate: REFERENCE,
  windowDays: 365,
  comfortGames: 2,
  minimumGames: 15,
  leagues: ['Example League 2029'],
  champions: [
    ...[...names].map((name) => ({ id: idOf(name), name })),
    ...UNPLAYED.map((name) => ({ id: `${NO_GAMES}${name.toLowerCase()}`, name })),
  ].toSorted((a, b) => (a.name < b.name ? -1 : 1)),
  curve: CURVE,
  baselines: {
    top: { players: 10, medianLights: 7 },
    jungle: { players: 10, medianLights: 9 },
    mid: { players: 10, medianLights: 9 },
    bot: { players: 10, medianLights: 8 },
    support: { players: 10, medianLights: 8 },
  },
  teams,
}
