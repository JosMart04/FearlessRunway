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
type Player = [
  name: string,
  pool: string,
  overrides?: Partial<Starter<RecordLight>>,
  /** The last game was this many days before those of everybody else. */
  earlier?: number,
]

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
    bot: ['Cindral', 'Kai\'Sa 5, Jinx 4, Varus 6, Ashe 3, Zeri 3, Aphelios 4, Caitlyn 2', {}, 90],
    support: ['Otterby', '', { manualPool: true, recordedGames: 58, recordedRole: 'top', windowGames: 31, lastPlayed: '2029-12-11' }],
  },
}

/** Champions nobody has as a comfort pick, so the search has something to find, and who picks them. */
const OTHERS: Record<Role, string> = {
  top: 'Camille 12, Fiora 4, Gwen 9, Jayce 11, Malphite 3',
  jungle: 'Gragas 5, Kindred 4, Nidalee 8, Pantheon 10',
  mid: 'Akali 9, Cassiopeia 6, LeBlanc 10, Neeko 1, Ryze 13',
  bot: 'Draven 9, Senna 4, Tristana 8',
  support: 'Bard 14, Milio 9, Neeko 12, Senna 2, Zyra 4',
}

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
const names = new Set<string>()
/** Picks of each champion in each role, by name. */
const picks: Record<string, number[]> = {}

const addPicks = (name: string, role: Role, games: number) => {
  names.add(name)
  ;(picks[name] ??= ROLES.map(() => 0))[ROLES.indexOf(role)]! += games
}

const parse = (entry: string) => {
  const [, name, count] = /^(.*) (\d+)$/.exec(entry)!
  return { name: name!, games: Number(count) }
}

for (const role of ROLES) {
  for (const { name, games } of OTHERS[role].split(', ').map(parse)) addPicks(name, role, games)
}

/** Won in an invented but steady way, and never every game. Some games have no valid result. */
export const winsOf = (games: number, undecided = 0): [number, number] => [
  Math.ceil((games - undecided) * 0.55),
  games - undecided,
]

/** One game of the three that Cindral played with it has no valid result, as it happens in the real data. */
const UNDECIDED: Record<string, number> = { Zeri: 1 }

const dayBefore = (days: number, from: string) =>
  new Date(Date.parse(from) - days * DAY).toISOString().slice(0, 10)

/** The champions of a `Name games` list, with invented games behind each one, all before a day. */
export const playedFrom = (list: string, from = REFERENCE) =>
  list
    .split(', ')
    .filter(Boolean)
    .map((entry, index) => {
      const { name, games: count } = parse(entry)
      const games = Array.from({ length: count }, (_, i): PlayedGame => [
        dayBefore(40 + index * 6 + i * 25, from),
        'Example Cup 2029',
        1 + ((index + i) % 5),
      ])
      return { name, championId: idOf(name), games }
    })

function starterFrom(role: Role, [player, list, overrides, earlier = 0]: Player): Starter<RecordLight> {
  const playerId = `example-${player.toLowerCase()}`
  const lights = playedFrom(list, dayBefore(earlier, REFERENCE)).map(({ name, championId, games }) => {
    addPicks(name, role, games.length)
    ;(evidence[playerId] ??= {})[championId] = games
    return { championId, games: games.length, wins: winsOf(games.length, UNDECIDED[name]), lastPlayed: games[0]![0] }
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
    lastPlayed: lights[0]?.lastPlayed ?? null,
    lights,
    ...overrides,
  }
}

const teams: Team<RecordLight>[] = Object.entries(TEAMS).map(([name, players]) => ({
  name,
  starters: ROLES.map((role) => starterFrom(role, players[role])),
}))

export const exampleEvidence = evidence

/** Invented too: a champion that pros pick more is spent more often, and it was open in fewer games. */
export const spentOf = (picked: readonly number[]) => {
  const total = Math.min(45, picked.reduce((sum, times) => sum + times, 0) * 2)
  const scale = total / Math.max(1, picked.reduce((sum, times) => sum + times, 0))
  const spentAs = picked.map((times) => Math.round(times * scale))
  const sum = spentAs.reduce((all, times) => all + times, 0)
  return { spent: [sum, 100 - Math.round(sum * 1.1)] as [number, number], spentAs }
}

export const examplePlanner: Planner = {
  schema: 1,
  referenceDate: REFERENCE,
  windowDays: 365,
  comfortGames: 2,
  minimumGames: 15,
  leagues: ['Example League 2029'],
  champions: [
    ...[...names].map((name) => ({
      id: idOf(name),
      name,
      picks: picks[name]!,
      allPicks: picks[name]!,
      ...spentOf(picks[name]!),
    })),
    ...UNPLAYED.map((name) => ({ id: `${NO_GAMES}${name.toLowerCase()}`, name, ...spentOf([0, 0, 0, 0, 0]) })),
  ].toSorted((a, b) => (a.name < b.name ? -1 : 1)),
  lookAhead: {
    games: 100,
    days: ['2029-08-02', dayBefore(40, REFERENCE)],
    minimumOpen: 20,
    everybody: [1000, 15800],
    // Like the real one in January: too long without games for the rule.
    age: 40,
    freshDays: 30,
    measured: {
      season: 'Example League 2029',
      series: 48,
      eve: 60,
      eveOneAGame: 90,
      fresh: 70,
      old: { days: 100, oneAGame: 80, rule: 90 },
    },
  },
  curve: CURVE,
  baselines: {
    top: { players: 10, medianLights: 7, medianGames: 38 },
    jungle: { players: 10, medianLights: 9, medianGames: 41.5 },
    mid: { players: 10, medianLights: 9, medianGames: 42 },
    bot: { players: 10, medianLights: 8, medianGames: 42 },
    support: { players: 10, medianLights: 8, medianGames: 40 },
  },
  coverage: {
    days: ['2028-02-05', dayBefore(40, REFERENCE)],
    leagues: [
      { league: 'Example League', season: 2028, series: 40, games: 98, first: '2028-02-05', last: '2028-11-26' },
      {
        league: 'Example League',
        season: 2029,
        series: 48,
        games: 121,
        first: '2029-02-03',
        last: dayBefore(40, REFERENCE),
      },
      { league: 'Example Cup', season: 2029, series: 9, games: 24, first: '2029-02-10', last: '2029-08-26' },
    ],
    missing: ['the Rival League 2029'],
  },
  teams,
}
