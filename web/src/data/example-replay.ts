/** Invented series for a clone without the match files. Champions exist; nothing else does. */
import { TURNS } from '../engine/draft.ts'
import { otherSide, ROLES, type RecordLight, type Role, type Side, type Team } from '../engine/types.ts'
import { examplePlanner, idOf, playedFrom } from './example.ts'
import type { Evidence } from './planner.ts'
import type { NightBefore, PlayedDraft, PlayedTurn, Replay, ReplayEvidence, Replays } from './replay.ts'

const DAY = '2029-09-15'

/** With an ID of the planner when it is a player who still plays for that team in the lineups. */
type Pools = Record<Role, [player: string, pool: string, playerId?: string]>

const HARBOR: Pools = {
  top: ['Dunmore', 'Renekton 6, Jax 5, Ornn 4, Gnar 4, Rumble 3, Aatrox 2'],
  jungle: ['Mosswick', 'Vi 7, Sejuani 6, Wukong 5, Jarvan IV 4, Maokai 3, Viego 3, Poppy 2'],
  mid: ['Ternby', 'Orianna 7, Azir 5, Syndra 4, Ahri 3, Sylas 2'],
  bot: ['Ferrowe', "Jinx 6, Kai'Sa 5, Ezreal 5, Varus 4, Jhin 3, Xayah 2, Ashe 2"],
  support: ['Junipry', 'Nautilus 6, Rell 5, Leona 5, Rakan 4, Alistar 3, Karma 3, Lulu 2'],
}
const SUMMIT: Pools = {
  top: ['Basaltine', "K'Sante 7, Gnar 5, Renekton 4, Jax 3, Ornn 2, Rumble 2"],
  jungle: ['Larkspur', 'Xin Zhao 6, Vi 5, Sejuani 4, Trundle 4, Nocturne 3, Lee Sin 3, Wukong 2'],
  mid: ['Vespery', 'Azir 7, Taliyah 5, Orianna 4, Hwei 4, Galio 3, Viktor 2, Corki 2'],
  bot: ['Cindral', "Varus 6, Kai'Sa 5, Aphelios 4, Zeri 3, Jinx 3, Caitlyn 2, Sivir 2"],
  support: ['Pellwick', 'Braum 5, Rell 5, Nautilus 4, Alistar 3, Leona 3, Rakan 2, Bard 2'],
}

/** Another day of Harbor: three of the five are in its lineup of 2030, and two others played top and support. */
const EARLIER: Pools = {
  top: ['Aldwin', 'Renekton 5, Jax 5, Ornn 3, Rumble 3, Camille 2'],
  jungle: ['Mosswick', 'Vi 6, Sejuani 6, Jarvan IV 4, Wukong 3, Trundle 2', 'example-mosswick'],
  mid: ['Ternby', 'Orianna 7, Azir 4, Syndra 4, Ahri 3', 'example-ternby'],
  bot: ['Ferrowe', 'Jinx 6, Varus 5, Ezreal 4, Jhin 3', 'example-ferrowe'],
  support: ['Sorrel', 'Nautilus 6, Leona 5, Rakan 4, Rell 3'],
}
const LANTERN: Pools = {
  top: ['Brindle', 'Camille 6, Fiora 5, Gwen 4, Jayce 3'],
  jungle: ['Hollin', 'Nidalee 6, Kindred 5, Pantheon 4, Gragas 2'],
  mid: ['Corwyn', 'Ryze 6, LeBlanc 5, Akali 4, Cassiopeia 3'],
  bot: ['Maddox', 'Draven 6, Tristana 5, Senna 3, Caitlyn 2'],
  support: ['Wexley', 'Bard 6, Milio 5, Zyra 3, Braum 2'],
}

/** Picks of each team in the order of the roles, then the ten bans in the order of the draft. */
const GAMES: [us: string, them: string, bans: string, winner: Side][] = [
  [
    'Renekton, Vi, Orianna, Jinx, Nautilus',
    "K'Sante, Xin Zhao, Azir, Varus, Rell",
    'Yone, Kindred, Neeko, Ryze, Pantheon, Gwen, Ashe, Viktor, Corki, Milio',
    'us',
  ],
  [
    "Jax, Sejuani, Syndra, Kai'Sa, Leona",
    'Gnar, Trundle, Taliyah, Aphelios, Braum',
    'Yone, Viktor, Corki, Ryze, Neeko, Gwen, Caitlyn, Xayah, Sivir, Milio',
    'them',
  ],
  [
    'Ornn, Wukong, Ahri, Ezreal, Rakan',
    'Camille, Nocturne, Hwei, Zeri, Alistar',
    'Galio, Sylas, Viktor, Corki, Jarvan IV, Viego, Ashe, Xayah, Sivir, Bard',
    'us',
  ],
  [
    'Rumble, Jarvan IV, LeBlanc, Jhin, Karma',
    'Aatrox, Lee Sin, Galio, Caitlyn, Bard',
    'Viktor, Corki, Sylas, Yone, Viego, Maokai, Ashe, Xayah, Sivir, Lulu',
    'us',
  ],
]
/** Four games of Lantern against Harbor. */
const EARLIER_GAMES: typeof GAMES = [
  [
    'Camille, Nidalee, Ryze, Draven, Bard',
    'Renekton, Vi, Orianna, Jinx, Nautilus',
    "Yone, K'Sante, Neeko, Gnar, Corki, Lulu, Viego, Taliyah, Galio, Poppy",
    'them',
  ],
  [
    'Fiora, Kindred, LeBlanc, Tristana, Milio',
    'Jax, Sejuani, Azir, Varus, Leona',
    "Yone, Gnar, Corki, K'Sante, Neeko, Kai'Sa, Viego, Karma, Galio, Poppy",
    'us',
  ],
  [
    'Gwen, Pantheon, Akali, Senna, Zyra',
    'Ornn, Jarvan IV, Syndra, Ezreal, Rakan',
    'Yone, Aphelios, Corki, Hwei, Neeko, Zeri, Viego, Karma, Galio, Maokai',
    'them',
  ],
  [
    'Jayce, Gragas, Cassiopeia, Caitlyn, Braum',
    'Rumble, Wukong, Ahri, Jhin, Rell',
    'Yone, Aatrox, Corki, Viktor, Neeko, Zeri, Viego, Karma, Galio, Maokai',
    'them',
  ],
]
/** Which role picks first, second and so on, always the same. */
const ORDER: Role[] = ['jungle', 'bot', 'mid', 'support', 'top']

function draftOf([us, them, bans, winner]: (typeof GAMES)[number], firstPick: Side): PlayedDraft {
  const picks = { us: us.split(', '), them: them.split(', ') }
  const left = { us: [...ORDER], them: [...ORDER] }
  const banned = bans.split(', ')
  const turns = TURNS.map(({ kind, first }): PlayedTurn => {
    if (kind === 'ban') return [idOf(banned.shift()!), null]
    const side = first ? firstPick : otherSide(firstPick)
    const role = left[side].shift()!
    return [idOf(picks[side][ROLES.indexOf(role)]!), role]
  })
  return { firstPick, winner, turns }
}

function teamOf(name: string, pools: Pools, evidence: Evidence, day = DAY): Team<RecordLight> {
  return {
    name,
    starters: ROLES.map((role) => {
      const [player, list, playerId = `example-replay-${player.toLowerCase()}`] = pools[role]
      const played = playedFrom(list, day)
      evidence[playerId] = Object.fromEntries(played.map(({ championId, games }) => [championId, games]))
      const windowGames = played.reduce((sum, { games }) => sum + games.length, 0) + 6
      return {
        role,
        player,
        playerId,
        manualPool: false,
        recordedGames: windowGames,
        recordedRole: role,
        windowGames,
        lights: played.map(({ championId, games }) => ({
          championId,
          games: games.length,
          lastPlayed: games[0]![0],
        })),
      }
    }),
  }
}

const evidence: Evidence = {}
const harbor = teamOf('Harbor', HARBOR, evidence)
const summit = teamOf('Summit', SUMMIT, evidence)
const { curve, leagues } = examplePlanner
/** A replay has no median of games. */
const baselines = Object.fromEntries(
  ROLES.map((role) => {
    const { players, medianLights } = examplePlanner.baselines[role]
    return [role, { players, medianLights }]
  }),
) as Replay['baselines']
/** Invented: the first champions of each pool are the ones that pros spent most. */
const nightBeforeOf = (teams: Team<RecordLight>[]): NightBefore => ({
  games: 100,
  days: ['2029-06-02', '2029-09-14'],
  minimumOpen: 20,
  everybody: [1000, 15900],
  champions: [
    ...new Map(
      teams.flatMap(({ starters }) =>
        starters.flatMap(({ lights }) =>
          lights.map(({ championId }, place) => {
            const picks = Math.max(4, 42 - 6 * place)
            return [championId, [championId, picks, 100 - picks] as [string, number, number]] as const
          }),
        ),
      ),
    ).values(),
  ],
})
const known = {
  day: DAY,
  leagues,
  curve,
  baselines,
  inFiveGames: false,
  nightBefore: nightBeforeOf([harbor, summit]),
}

const final: Replay = {
  ...known,
  event: 'Example Cup 2029',
  stage: 'Final',
  format: 'bo5',
  teams: [harbor, summit],
  lineups: [0, 1],
  games: GAMES.map((game, index) => draftOf(game, index % 2 === 0 ? 'us' : 'them')),
}
const short: Replay = {
  ...known,
  event: 'Example Cup 2029',
  stage: 'Groups',
  format: 'bo3',
  teams: [summit, harbor],
  lineups: [1, 0],
  games: GAMES.slice(0, 2).map(([us, them, bans], index) =>
    draftOf([them, us, bans, 'us'], index % 2 === 0 ? 'them' : 'us'),
  ),
}

const EARLIER_DAY = '2029-10-06'
const earlierEvidence: Evidence = {}
const lantern = teamOf('Lantern', LANTERN, earlierEvidence, EARLIER_DAY)
const harborThen = teamOf('Harbor', EARLIER, earlierEvidence, EARLIER_DAY)
/** The last of the list. With Harbor as the opponent, its picks and bans fill the example. */
const earlier: Replay = {
  ...known,
  day: EARLIER_DAY,
  event: 'Example Cup 2029',
  stage: 'Autumn',
  format: 'bo5',
  teams: [lantern, harborThen],
  lineups: [null, 0],
  games: EARLIER_GAMES.map((game, index) => draftOf(game, index % 2 === 0 ? 'them' : 'us')),
  nightBefore: nightBeforeOf([lantern, harborThen]),
}

export const exampleReplays: Replays = {
  schema: 1,
  fiveGames: {
    series: 10,
    minimumGames: 40,
    picks: 80,
    comfort: [66, 62, 58, 52, 48],
  },
  series: [final, short, earlier],
}

export const exampleReplayGames: ReplayEvidence = [evidence, evidence, earlierEvidence]
