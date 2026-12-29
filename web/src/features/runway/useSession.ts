import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type SetStateAction,
} from 'react'
import type { Ghost } from '../../data/ghost.ts'
import type { Dataset } from '../../data/load.ts'
import { playersById, type Players } from '../../data/players.ts'
import {
  editNotes,
  noteKey,
  personIn,
  rosterOf,
  withNotes,
  type Crew,
  type Edit,
} from '../../engine/crew.ts'
import type { History } from '../../engine/history.ts'
import { onlyTheyBan } from '../../engine/real-opponent.ts'
import type { Role, Side, Team } from '../../engine/types.ts'
import { isOriginal, write, type Problem, type Work } from '../session/saved.ts'
import { createKeeper, keyOf, NO_KEEPER, type KeeperState, type Opened } from '../session/store.ts'
import type { Focus } from './focus.ts'
import { lineupsOf, planReducer, startPlan, type Plan, type PlanAction } from './plan.ts'

/** Where the work of the coach stands with the browser. */
export interface Saving {
  state: KeeperState
  /** Something from the last visit is on the screen, and nobody has closed the notice. */
  restored: boolean
  /** What was saved and could not be used. */
  problems: Problem[]
  dismiss: () => void
}

/** What the coach is working on. It lives above the screens: going to another one keeps it. */
export interface Session {
  history: History<Plan>
  dispatch: Dispatch<PlanAction>
  /** The eight lineups with every change of the coach. */
  teams: Team[]
  /** The players as they would be after one note, or without any note on that player. */
  pool: {
    edited: (side: Side, role: Role, championId: string, edit: Edit) => Crew
    restored: (side: Side, role: Role) => Crew
  }
  /** Everybody in the dataset, once a screen has asked for them. */
  players: { data: Players | null; failed: boolean; load: () => void }
  /** The game shown in Runway, and what its panel talks about. */
  game: number
  setGame: (game: number) => void
  focus: Focus | null
  setFocus: Dispatch<SetStateAction<Focus | null>>
  /**
   * The turn that the coach chose, in the game that is open. Null as soon as it is not empty, whatever
   * filled it: another screen can undo, redo or open the other plan.
   */
  turn: number | null
  setTurn: (turn: number | null) => void
  /**
   * The draft goes on through picks only, in every game. Bans that are there stay. Never saved. It starts on by itself
   * in an example where only the opponent bans, until the coach says otherwise.
   */
  skipBans: boolean
  setSkipBans: (skip: boolean) => void
  saving: Saving
  /** The list of likely picks for the rival. Off until somebody turns it on, and never saved. */
  ghost: { on: boolean; data: Ghost | null; failed: boolean; toggle: () => void; retry: () => void }
  /** Puts the work of a file or of a link in the place of this one, in a single step. */
  open: (work: Work, from: 'file' | 'link') => void
  /** That was the last thing that happened. */
  justOpened: 'file' | 'link' | null
  /** Why the plan of a link was not opened, until somebody closes it. */
  notOpened: NotOpened | null
  setNotOpened: (notOpened: NotOpened | null) => void
}

export interface NotOpened {
  reason: string
  /** Missing when it would end the same. */
  retry?: () => void
}

interface Start {
  /** Off: nothing is ever written in the browser. A practice copy lives only on the screen. */
  keep?: boolean
  focus?: Focus | null
  turn?: number | null
}

export function useSession(
  dataset: Dataset,
  opened: Opened,
  { keep = true, focus: firstFocus = null, turn: firstTurn = null }: Start = {},
): Session {
  const { planner } = dataset
  const [data, setPlayers] = useState(opened.players)
  const [failed, setFailed] = useState(opened.playersMissing)
  const byId = useMemo(() => data && playersById(data), [data])
  const [history, dispatch] = useReducer(planReducer(planner.teams, byId), opened.plan, startPlan)
  const [game, setGame] = useState(opened.game)
  const [focus, setFocus] = useState(firstFocus)
  const [chosen, setChosen] = useState({ game: opened.game, turn: firstTurn })
  /** What the coach said, for as long as the app is open: it never goes back on because another series was loaded. */
  const [skips, setSkipBans] = useState<boolean | null>(null)
  const [arrived, setArrived] = useState<{ plan: Plan; from: 'file' | 'link' } | null>(null)
  const [notOpened, setNotOpened] = useState<NotOpened | null>(null)

  const plan = history.present
  const teams = useMemo(() => rosterOf(planner.teams, plan.crew, byId), [planner, plan.crew, byId])

  const load = useCallback(() => {
    setFailed(false)
    dataset.loadPlayers().then(setPlayers, (error: unknown) => {
      console.error(error)
      setFailed(true)
    })
  }, [dataset])

  const skipBans = skips ?? (plan.example !== null && onlyTheyBan(plan.series))

  const { games } = plan.series
  const shown = Math.min(game, games.length - 1)
  const waits = chosen.game === shown && chosen.turn !== null && !games[shown]!.slots[chosen.turn]

  const keyOfPool = (side: Side, role: Role) => {
    const crew = byId ? plan.crew : { ...plan.crew, seats: {} }
    return noteKey(personIn(planner.teams, crew, planner.teams[plan.teams[side]]!.name, role), role)
  }
  const pool: Session['pool'] = {
    edited: (side, role, championId, edit) => {
      const key = keyOfPool(side, role)
      const starter = lineupsOf(teams, plan)[side].starters.find((one) => one.role === role)!
      const record = [...starter.lights.filter((light) => !light.added), ...(starter.removed ?? [])]
      const inRecord = record.some((light) => light.championId === championId)
      return withNotes(plan.crew, key, editNotes(plan.crew.notes[key] ?? [], inRecord, championId, edit))
    },
    restored: (side, role) => withNotes(plan.crew, keyOfPool(side, role), []),
  }

  const saving = useSaving(dataset, opened, plan, game, keep)
  return {
    history,
    dispatch,
    teams,
    pool,
    players: { data, failed, load },
    game,
    setGame,
    focus,
    setFocus,
    turn: waits ? chosen.turn : null,
    setTurn: (turn) => setChosen({ game: shown, turn }),
    skipBans,
    setSkipBans,
    ghost: useGhost(dataset),
    saving,
    open: (work, from) => {
      setFocus(null)
      setChosen({ game: work.game, turn: null })
      setGame(work.game)
      setArrived({ plan: work.plan, from })
      setNotOpened(null)
      // What it says of the work of before is not true of this one.
      saving.dismiss()
      dispatch({ type: 'open', plan: work.plan })
    },
    justOpened: arrived?.plan === plan ? arrived.from : null,
    notOpened,
    setNotOpened,
  }
}

function useGhost(dataset: Dataset): Session['ghost'] {
  const [on, setOn] = useState(false)
  const [data, setData] = useState<Ghost | null>(null)
  const [failed, setFailed] = useState(false)
  const load = () => {
    setFailed(false)
    dataset.loadGhost().then(setData, (error: unknown) => {
      console.error(error)
      setFailed(true)
    })
  }
  return {
    on,
    data,
    failed,
    toggle: () => {
      if (!on && !data) load()
      setOn(!on)
    },
    retry: load,
  }
}

/** Saves after every change, and never before the first one: a visit alone leaves nothing behind. */
function useSaving(dataset: Dataset, opened: Opened, plan: Plan, game: number, keep: boolean): Saving {
  const [keeper] = useState(() => (keep ? createKeeper(keyOf(dataset), opened.blocked) : NO_KEEPER))
  const state = useSyncExternalStore(keeper.subscribe, keeper.state)
  const [dismissed, setDismissed] = useState(false)
  const touched = useRef(false)

  useEffect(() => {
    if (plan !== opened.plan || game !== opened.game) touched.current = true
    if (!touched.current) return
    const { planner } = dataset
    keeper.keep(isOriginal(plan, planner) ? null : write({ plan, game }, planner))
  }, [dataset, keeper, opened, plan, game])

  return {
    state,
    restored: opened.restored && !dismissed,
    problems: dismissed ? [] : opened.problems,
    dismiss: () => setDismissed(true),
  }
}
