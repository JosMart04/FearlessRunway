/** Invented picks for a clone without the match files. */
import { ROLES, type Role } from '../engine/types.ts'
import { idOf } from './example.ts'
import type { Ghost, RolePicks } from './ghost.ts'

const PICKS: Record<Role, string> = {
  top: "K'Sante 9, Gnar 8, Renekton 6, Jax 5, Ornn 5, Rumble 4, Aatrox 3",
  jungle: 'Vi 9, Sejuani 8, Xin Zhao 7, Trundle 6, Wukong 5, Maokai 3, Poppy 2',
  mid: 'Azir 9, Orianna 8, Taliyah 7, Syndra 6, Ahri 5, Corki 3, Rumble 2',
  bot: "Kai'Sa 9, Jinx 8, Varus 7, Ezreal 6, Ashe 4, Zeri 4, Corki 2",
  support: 'Nautilus 9, Rell 8, Leona 7, Braum 6, Rakan 5, Alistar 3, Poppy 2',
}

const picksOf = (list: string): RolePicks => {
  const champions = list.split(', ').map((entry): [string, number] => {
    const [, name, count] = /^(.*) (\d+)$/.exec(entry)!
    return [idOf(name!), Number(count)]
  })
  return { picks: champions.reduce((sum, [, count]) => sum + count, 0), champions }
}

export const exampleGhost: Ghost = {
  schema: 1,
  games: 20,
  days: ['2029-10-01', '2029-12-10'],
  leagues: ['Example League 2029'],
  roles: Object.fromEntries(ROLES.map((role) => [role, picksOf(PICKS[role])])) as Ghost['roles'],
  once: { 'example-basaltine': [idOf('Gwen')], 'example-vespery': [idOf('Ryze')] },
  measured: {
    season: 'Example League 2029',
    series: 10,
    five: { hits: 80, picks: 200, low: 33, high: 47 },
    three: { hits: 50, picks: 200, low: 19, high: 31 },
    role: 76,
    opening: { hits: 22, picks: 60, low: 25, high: 49 },
    chance: 33,
  },
}
