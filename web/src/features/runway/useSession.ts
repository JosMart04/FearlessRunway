import { useReducer, useState, type Dispatch, type SetStateAction } from 'react'
import type { History } from '../../engine/history.ts'
import type { Team } from '../../engine/types.ts'
import type { Focus } from './focus.ts'
import { planReducer, startPlan, type Plan, type PlanAction } from './plan.ts'

/** What the coach is working on. It lives above the screens: going to another one keeps it. */
export interface Session {
  history: History<Plan>
  dispatch: Dispatch<PlanAction>
  /** The game shown in Runway, and what its panel talks about. */
  game: number
  setGame: (game: number) => void
  focus: Focus | null
  setFocus: Dispatch<SetStateAction<Focus | null>>
  /** The turn of the draft that waits for a champion. A ban turn makes banning the main action. */
  turn: number | null
  setTurn: (turn: number | null) => void
}

export function useSession(teams: Team[]): Session {
  const [history, dispatch] = useReducer(planReducer(teams), startPlan())
  const [game, setGame] = useState(0)
  const [focus, setFocus] = useState<Focus | null>(null)
  const [turn, setTurn] = useState<number | null>(null)
  return { history, dispatch, game, setGame, focus, setFocus, turn, setTurn }
}
