import { expect, it } from 'vitest'
import { exampleReplays } from '../../data/example-replay.ts'
import { TURNS } from '../../engine/draft.ts'
import { figuresOf } from './figures.ts'

it('every number is counted from the drafts of the series, and none is written by hand', () => {
  for (const replay of exampleReplays.series) {
    const { games, teams, day } = figuresOf(replay)
    expect(teams).toEqual(replay.teams.map(({ name }) => name))
    expect(day).toBe(replay.day)
    expect(games).toHaveLength(replay.games.length)
    // The same count another way: the lights of the ten players that nobody had played yet.
    const lights = replay.teams.flatMap(({ starters }) => starters.flatMap((starter) => starter.lights))
    const played = new Set<string>()
    for (const [game, { left, said }] of games.entries()) {
      expect(left).toBe(lights.filter(({ championId }) => !played.has(championId)).length)
      // Before Game 1 nothing had been spent, so there was nothing to say.
      expect(said === null).toBe(game === 0)
      replay.games[game]!.turns.forEach(([championId], turn) => TURNS[turn]!.kind === 'pick' && played.add(championId))
    }
  }
})
