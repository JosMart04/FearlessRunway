import { TURNS, turnSide } from './draft.ts'
import { teamRunways } from './runway.ts'
import { createSeries, place, type Format, type Series } from './series.ts'
import type { Lineups } from './types.ts'

/**
 * A series filled by one rule: each player takes the comfort champion they have played most
 * among those still free. It is not a prediction. The shortest runway of the team picks first,
 * nobody bans, and players without comfort champions leave their turn empty. What the coach added has
 * no games, so it goes after what the player has played, in the order it was written. What is to practice
 * stays out, as if it were not there: putting it in a game would say that the player will play it.
 */
export function exampleSeries(lineups: Lineups, format: Format = 'bo5'): Series {
  let series = createSeries(format)
  series.games.forEach((draft, game) => {
    TURNS.forEach((turn, slot) => {
      if (turn.kind !== 'pick') return
      const side = turnSide(slot, draft.firstPick)
      const [next] = teamRunways(series, game, side, lineups)
        .filter((view) => view.picked === null)
        .map(({ lights, starter }) => ({
          role: starter.role,
          free: lights.filter((light) => light.state.kind === 'available' && !light.practice),
        }))
        .filter(({ free }) => free.length > 0)
        .sort((a, b) => a.free.length - b.free.length)
      if (!next) return
      const [favourite] = next.free.sort((a, b) => (b.games ?? 0) - (a.games ?? 0))
      const placement = { championId: favourite!.championId, role: next.role }
      const result = place(series, game, slot, placement)
      if (result.ok) series = result.series
    })
  })
  return series
}
