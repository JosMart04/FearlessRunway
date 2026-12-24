/** Invented players for a clone without the match files: the two teams, and some without a spot. */
import type { Role } from '../engine/types.ts'
import { examplePlanner, idOf, playedFrom, winsOf } from './example.ts'
import type { Evidence, PlayedGame } from './planner.ts'
import type { Player, Players } from './players.ts'

const TEAMS = ['Harbor', 'Summit', 'Lantern', 'Orchard']

/** Name, usual role, last team and pool. Otterby plays support in 2030: the record is as top. */
const OTHERS: [name: string, role: Role, team: number, pool: string][] = [
  ['Otterby', 'top', 1, 'Ornn 7, K\'Sante 6, Gnar 5, Sejuani 3, Renekton 4'],
  ['Brindle', 'top', 2, 'Aatrox 6, Camille 4, Jax 5, Gwen 3, Renekton 2, Rumble 2'],
  ['Hollin', 'jungle', 2, 'Nidalee 5, Vi 4, Lee Sin 6, Xin Zhao 3, Viego 2'],
  ['Tarnwell', 'mid', 3, 'Ryze 6, Azir 4, LeBlanc 5, Neeko 2, Ahri 3, Akali 2'],
  ['Copperly', 'bot', 3, 'Draven 7, Tristana 4, Jinx 3, Senna 2, Lucian 5'],
  ['Wexley', 'support', 2, 'Bard 6, Milio 4, Leona 3, Zyra 2, Rell 5'],
]

export const exampleOthers: Evidence = {}

const old = (day: string, game: number): PlayedGame => [day, 'Example League 2028', game]
/** Every other game of the players of the two teams: once in the year, or from before it. */
export const exampleRest: Evidence = {
  'example-ternby': {
    [idOf('Ryze')]: [['2029-08-18', 'Example Cup 2029', 2], old('2028-10-07', 1), old('2028-06-10', 3)],
    [idOf('LeBlanc')]: [old('2028-09-02', 2)],
  },
  'example-mosswick': { [idOf('Pantheon')]: [['2029-06-09', 'Example Cup 2029', 1]] },
  'example-ferrowe': { [idOf('Draven')]: [old('2028-03-11', 1), old('2028-03-04', 2)] },
}

const others = OTHERS.map(([name, role, team, pool]): Player => {
  const id = `example-${name.toLowerCase()}`
  const played = playedFrom(pool)
  exampleOthers[id] = Object.fromEntries(played.map(({ championId, games }) => [championId, games]))
  const total = played.reduce((sum, { games }) => sum + games.length, 0)
  return {
    id,
    name,
    role,
    team,
    recordedGames: name === 'Otterby' ? 58 : total + 12,
    windowGames: name === 'Otterby' ? 31 : total + 4,
    lastPlayed: played[0]!.games[0]![0],
    champions: played.map(({ championId, games }) => ({
      championId,
      games: games.length,
      wins: winsOf(games.length),
      lastPlayed: games[0]![0],
      leagues: [0],
    })),
  }
})

const starters = examplePlanner.teams.flatMap(({ starters: list }, team) =>
  list
    .filter(({ recordedGames, manualPool }) => recordedGames > 0 && !manualPool)
    .map((starter): Player => ({
      id: starter.playerId!,
      name: starter.player!,
      role: starter.recordedRole,
      team,
      recordedGames: starter.recordedGames,
      windowGames: starter.windowGames,
      lastPlayed: starter.lights[0]!.lastPlayed,
      champions: starter.lights.map((light) => ({ ...light, wins: light.wins!, leagues: [0] })),
    })),
)

const players = [...starters, ...others]
const duo = (a: string, b: string, games: number, team: number) => ({
  players: [a, b].map((name) => players.findIndex((player) => player.name === name)) as [number, number],
  games,
  wins: winsOf(games),
  teams: [team],
  lastPlayed: '2029-12-02',
})

export const examplePlayers: Players = {
  schema: 1,
  duoGames: 20,
  leagues: examplePlanner.leagues,
  teams: TEAMS,
  players,
  duos: [duo('Ferrowe', 'Junipry', 64, 3), duo('Basaltine', 'Vespery', 41, 1), duo('Mosswick', 'Ternby', 38, 0)],
}
