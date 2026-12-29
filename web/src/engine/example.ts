import { TURNS, turnSide } from './draft.ts'
import type { RealSeries } from './real-opponent.ts'
import { teamRunways } from './runway.ts'
import { createSeries, place, withGame, type Format, type Placement, type Series } from './series.ts'
import type { Lineups } from './types.ts'

/**
 * A series filled by one rule: each player takes the comfort champion they have played most
 * among those still free. It is not a prediction. The shortest runway of the team picks first,
 * nobody bans, and players without comfort champions leave their turn empty. What the coach added has
 * no games, so it goes after what the player has played, in the order it was written. What is to practice
 * stays out, as if it were not there: putting it in a game would say that the player will play it.
 *
 * With a real series of the opponent, it does what it did that day and only our side follows the rule. What no longer
 * fits leaves its turn empty: nothing replaces it, and our players do not know that it was coming.
 */
export function exampleSeries(lineups: Lineups, format: Format = 'bo5', real: RealSeries | null = null): Series {
  let series = createSeries(format)
  const put = (game: number, slot: number, placement: Placement) => {
    const result = place(series, game, slot, placement)
    if (result.ok) series = result.series
  }
  series.games.forEach((empty, game) => {
    const played = real?.games[game]
    // A game that was not played stays for the coach.
    if (real && !played) return
    const firstPick = played?.firstPick ?? empty.firstPick
    if (played) series = withGame(series, game, { ...empty, firstPick, firstPickAssumed: false })
    TURNS.forEach((turn, slot) => {
      const side = turnSide(slot, firstPick)
      const theirs = side === 'them' && played?.turns[slot]
      if (theirs) return put(game, slot, { championId: theirs[0], role: theirs[1] })
      if (turn.kind !== 'pick' || (played && side === 'them')) return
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
      put(game, slot, { championId: favourite!.championId, role: next.role })
    })
  })
  return series
}
