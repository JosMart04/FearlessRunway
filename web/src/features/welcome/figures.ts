import type { Replay } from '../../data/replay.ts'
import { nightOf, totalOf } from '../../engine/night.ts'

/** What the welcome shows of a real series: every number is counted from its file. */
export interface Figures {
  /** The two teams, as Replay names them. */
  teams: [string, string]
  day: string
  /** Before each game that was played, the comfort picks that the ten players still had, all together. */
  games: {
    left: number
    /** What the rule would have said the night before. Null in Game 1, where nothing had been spent. */
    said: number | null
  }[]
}

export function figuresOf(replay: Replay): Figures {
  const players = nightOf(replay)
  const [us, them] = replay.teams
  return {
    teams: [us.name, them.name],
    day: replay.day,
    games: replay.games.map((_, game) => {
      const { left, said } = totalOf(players, game)
      return { left, said: game === 0 ? null : said }
    }),
  }
}
