/**
 * Invented report for a clone without the match files: Summit has a full season, and Harbor too few
 * games to call anything a habit. Every team, game and number here is made up.
 */
import { ROLES } from '../engine/types.ts'
import { idOf } from './example.ts'
import type {
  Count,
  GameRow,
  Objective,
  Scout,
  SelectionRow,
  TeamReport,
  Tendency,
} from './scout.ts'

const OPPONENTS = [
  { name: 'Harbor', lineup: 0 },
  { name: 'Lantern', lineup: null },
  { name: 'Orchard', lineup: null },
  { name: 'Quarry', lineup: null },
  { name: 'Summit', lineup: 1 },
]
const HARBOR = 0
const SUMMIT = 4

/** Games of each series, in order, with the opponent changing every time. */
function season(lengths: number[], opponents: number[]): GameRow[] {
  let index = 0
  return lengths.flatMap((length, series) =>
    Array.from({ length }, (_, game): GameRow => {
      const row = index++
      return [
        new Date(Date.UTC(2029, 1, 3 + series * 14)).toISOString().slice(0, 10),
        opponents[series % opponents.length]!,
        game + 1,
        row % 3 !== 0,
        series,
        // Comfort picks get scarcer as the series goes on.
        game === 0 ? 4 : game === 1 ? 4 - (row % 2) : 3,
        5,
        ROLES[(row * 2) % 5]!,
        ROLES[(row * 3 + 1) % 5]!,
      ]
    }),
  )
}

/** Summit in Game 1 takes turns, and after it the team that won the game before is on blue. */
const onBlueIn = (own: GameRow[], row: number) =>
  own[row]![2] === 1 ? own[row]![4] % 5 !== 0 : own[row - 1]![3]

/** The same season of Summit seen as games of the league, and some that it did not play. */
function selection(own: GameRow[]): SelectionRow[] {
  const played = own.map(([day, opponent, game, won, series], row): SelectionRow => {
    const onBlue = onBlueIn(own, row)
    const picksFirst = row % 5 >= 3
    return [
      day,
      onBlue ? SUMMIT : opponent,
      onBlue ? opponent : SUMMIT,
      game,
      won === onBlue,
      picksFirst === onBlue,
      series,
    ]
  })
  const start = own.at(-1)![4] + 1
  const rest = Array.from({ length: 36 }, (_, row): SelectionRow => {
    const series = Math.floor(row / 2)
    const [one, other] = [series % 4, (series + 1 + (series % 3)) % 4]
    const swap = row % 4 === 1
    return ['2029-08-11', swap ? other : one, swap ? one : other, (row % 2) + 1, row % 5 < 3, row % 3 === 0, start + series]
  })
  return [...played, ...rest]
}

type Rule = (game: number) => boolean

/** Splits the games that count in those where it happened and the rest. */
const split = (games: number, happened: Rule, counts: Rule = () => true) => {
  const indexes = Array.from({ length: games }, (_, index) => index).filter(counts)
  return { seen: indexes.filter(happened), rest: indexes.filter((index) => !happened(index)) }
}

const long = season([3, 2, 4, 3, 2, 5, 3, 2, 3, 4, 2, 3, 2, 2], [HARBOR, 1, 2, 3])
const half = long.filter((game) => game[4] < 6).length

const TENDENCIES: Tendency[] = [
  {
    kind: 'ban',
    subject: idOf('Nautilus'),
    strength: 'strong',
    change: 'up',
    ...split(40, (game) => game % 7 === 0 || (game > 20 && game % 2 === 0), (game) => game % 5 !== 4),
    league: [18, 150],
    leagueHalves: [
      [8, 72],
      [10, 78],
    ],
    interval: [20, 52],
  },
  {
    kind: 'objective',
    subject: 'rift_herald',
    strength: 'strong',
    change: null,
    ...split(40, (game) => game % 10 < 7),
    league: [90, 180],
    leagueHalves: [
      [45, 90],
      [45, 90],
    ],
    interval: [55, 82],
  },
  {
    kind: 'side',
    subject: 'blue',
    strength: 'strong',
    change: null,
    ...split(40, (game) => onBlueIn(long, game)),
    league: [90, 180],
    leagueHalves: [
      [45, 90],
      [45, 90],
    ],
    interval: [52, 80],
  },
  {
    kind: 'order',
    subject: 'second',
    strength: 'lean',
    change: null,
    ...split(40, (game) => game % 5 < 3),
    league: [90, 180],
    leagueHalves: [
      [45, 90],
      [45, 90],
    ],
    interval: [45, 74],
  },
]

const HALF: Count = [90, 180]
const OBJECTIVES: Objective[] = [
  { objective: 'dragon', ...split(40, (game) => game % 2 === 0), league: HALF, averageMinute: 7.5, leagueAverageMinute: 7.5 },
  { objective: 'void_grub', ...split(40, (game) => game % 5 < 2), league: HALF, averageMinute: null, leagueAverageMinute: 9 },
  { objective: 'rift_herald', ...split(40, (game) => game % 10 < 7), league: HALF, averageMinute: 16, leagueAverageMinute: 16.5 },
]

const stage = (champions: number | null, comfort: Count, reached: Count) => ({
  champions,
  leagueChampions: 34,
  leagueTeams: 3,
  leagueComfort: comfort,
  leagueReached: reached,
  leagueFirstPick: [12, 14, 18, 16, 10],
  leagueLastPick: [22, 12, 14, 6, 16],
})

const record = (role: (typeof ROLES)[number], comfort: Count[]) => ({
  role,
  comfort,
  roleComfort: [
    [78, 100],
    [72, 100],
    [66, 100],
  ] as Count[],
})

const ORIANNA: Tendency = {
  kind: 'ban',
  subject: idOf('Orianna'),
  strength: null,
  change: 'up',
  ...split(40, (game) => game > 19 && game % 3 !== 0, (game) => game % 4 !== 3),
  league: [20, 160],
  leagueHalves: [
    [10, 80],
    [10, 80],
  ],
  interval: [19, 51],
}

const summit: TeamReport = {
  name: 'Summit',
  games: long,
  firstHalf: half,
  strong: { passed: 3, byChance: 1 },
  lean: { passed: 1, byChance: 2 },
  tendencies: TENDENCIES,
  bans: [
    TENDENCIES[0]!,
    ORIANNA,
  ],
  changes: [ORIANNA, TENDENCIES[0]!],
  changesByChance: 3,
  changesCompared: 52,
  objectives: OBJECTIVES,
  stages: [stage(31, [140, 180], [84, 110]), stage(33.5, [128, 180], [80, 110]), stage(35, [92, 140], [92, 140])],
  starters: [
    { stays: true, games: 40, record: record('top', [[12, 14], [10, 14], [8, 12]]) },
    { stays: false, games: 0, record: record('jungle', [[2, 4], [1, 3], [1, 2]]) },
    { stays: true, games: 40, record: record('mid', [[13, 14], [11, 14], [9, 12]]) },
    { stays: true, games: 18, record: record('bot', [[11, 14], [10, 14], [8, 12]]) },
    { stays: false, games: 0, record: record('top', [[9, 12], [8, 11], [3, 8]]) },
  ],
  vision: { wards: 1040, games: 40, square: 45, seen: 88, league: [198, 180] },
}

const short = season([2, 3, 2, 3, 2], [SUMMIT, 1, 3])

const harbor: TeamReport = {
  name: 'Harbor',
  games: short,
  firstHalf: 7,
  strong: { passed: 0, byChance: 0 },
  lean: { passed: 0, byChance: 0 },
  tendencies: [],
  bans: [],
  changes: [],
  changesByChance: 0,
  changesCompared: 0,
  objectives: (['dragon', 'void_grub', 'rift_herald'] as const).map((objective) => ({
    objective,
    ...split(short.length, (game) => game % 2 === 0),
    league: [104, 208],
    averageMinute: null,
    leagueAverageMinute: 9,
  })),
  stages: [stage(null, [168, 208], [96, 120]), stage(null, [150, 208], [88, 120]), stage(null, [110, 160], [110, 160])],
  starters: ROLES.map((role, index) => ({
    stays: index === 2,
    games: index === 2 ? 12 : 0,
    record: role === 'top' ? null : record(role, [[4, 5], [4, 5], [1, 2]]),
  })),
  vision: { wards: 312, games: 12, square: null, seen: null, league: null },
}

export const exampleScout: Scout = {
  schema: 1,
  league: 'Example League 2029',
  patterns: 60,
  rule: { games: 20, times: 10, points: 8, changePoints: 20, changeGames: 10, championGames: 10 },
  opponents: OPPONENTS,
  selection: selection(long),
  teams: [harbor, summit],
}
