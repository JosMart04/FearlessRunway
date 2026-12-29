import { useReducedMotion } from 'motion/react'
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Dataset } from '../../data/load.ts'
import { hasGames, NO_GAMES_COPY } from '../../engine/champions.ts'
import { chanceAt } from '../../engine/curve.ts'
import {
  apply,
  contested as contestedOf,
  costOf,
  likelyRole,
  mainAction as mainActionOf,
  painOf,
  type Action,
} from '../../engine/decision.ts'
import { TURNS, turnSide } from '../../engine/draft.ts'
import {
  conflicts as conflictsOf,
  countPlaced,
  resetGame,
  setFirstPick,
} from '../../engine/editing.ts'
import { candidates, drawOne, ghostTurn } from '../../engine/ghost.ts'
import { exampleSeries } from '../../engine/example.ts'
import { alertOf, headline, roleToSee } from '../../engine/headline.ts'
import { practiceOf } from '../../engine/practice.ts'
import { lookAhead, referenceOf } from '../../engine/lookahead.ts'
import { lostTurn, pickerOf, seriesToLoad } from '../../engine/real-opponent.ts'
import { draftStates, recordOf, starterOf, type LightState, type Runway } from '../../engine/runway.ts'
import {
  clearSlot,
  GAMES,
  nextTurn,
  pickOf,
  playedBefore,
  type Format,
  type Series,
} from '../../engine/series.ts'
import type { Answer } from '../../engine/one-role.ts'
import { ROLES, type Role, type Side } from '../../engine/types.ts'
import { Credits } from '../../ui/Credits.tsx'
import { pointerPlace } from '../../ui/pointer.ts'
import { Menu } from '../../ui/Menu.tsx'
import { Steps } from '../../ui/Steps.tsx'
import { TopBar } from '../../ui/TopBar.tsx'
import { useFromTop } from '../../ui/useFromTop.ts'
import { useMatch } from '../../ui/useMatch.ts'
import { addressOf, leaveRole, showRole, titleOf, useRoleAddress } from '../../ui/useScreen.ts'
import { drawnCopy } from '../ghost/copy.ts'
import { GhostPanel } from '../ghost/GhostPanel.tsx'
import { fullCopy } from '../pool/copy.ts'
import { PoolEditor } from '../pool/PoolEditor.tsx'
import { SavedNotice } from '../session/SavedNotice.tsx'
import { ChampionPanel } from './ChampionPanel.tsx'
import { ChampionSearch } from './ChampionSearch.tsx'
import {
  completeCopy,
  date,
  headlineCopy,
  painCopy,
  refusalCopy,
  removedCopy,
  ROLE_NAMES,
} from './copy.ts'
import { DraftBoard } from './DraftBoard.tsx'
import { ExampleNotice } from './ExampleNotice.tsx'
import { panelSide, sameFocus, type Focus } from './focus.ts'
import { isInUse, isLeaving, laneButton, useChoice } from './keyboard.ts'
import { Legend } from './Legend.tsx'
import { exampleState, lineupsOf, versionOf, type Plan, type PlanAction, type Version } from './plan.ts'
import {
  asPlayedCopy,
  CANCELLED_COPY,
  FAILED_COPY,
  LOADING_COPY,
  lostCopy,
  noticeCopy,
  originOf,
  picksOf,
  type KnownReplays,
} from './real-copy.ts'
import { RunwayPanel } from './RunwayPanel.tsx'
import { spendingCopy } from './look-ahead-copy.ts'
import { markedCopy } from './practice-copy.ts'
import { banWarning, fewGamesCopy, uncheckedCopy } from '../scout/ban-warning.ts'
import { useBans } from './useBans.ts'
import { Stage } from './Stage.tsx'
import { useDrag } from './useDrag.ts'
import type { Session } from './useSession.ts'
import { useOneClick } from './useOneClick.ts'
import { useShortcuts } from './useShortcuts.ts'
import { CompareButton, VersionChoice } from './Versions.tsx'
import { NotHere } from './NotHere.tsx'
import { OurPlayer } from './OurPlayer.tsx'
import { MarkedForRival } from './WhatToPractice.tsx'
import { answeredCopy, calmCopy, CLOSE_COPY, isBlankSeries, openCopy } from './one-role-copy.ts'
import { OneRole } from './OneRole.tsx'
import { allRunways, STEP, WAVE_LENGTH, waveOn, type GameViews, type Pace, type Wave } from './wave.ts'
import './RunwayScreen.css'

const FORMATS: Record<Format, string> = { bo3: 'Bo3', bo5: 'Bo5' }
/** It has to fit in one line of the bar with the longest names of teams. The whole name says whose it is. */
const LOAD_REAL = 'Load series'
/** Letters of a title from which the button next to it has to be short. "Mid is almost out of runway in Game 4." has 38. */
const LONG_TITLE = 40

/** Room for the panel next to the runways. On smaller screens it covers some of them. */
const hasSidePanel = () => window.matchMedia('(width >= 1240px)').matches

/** Long enough to cross the runways without lighting up everything on the way. */
const HOVER_DELAY = 70

/** The five games of one role are seen with every light on for this long, before the example of the welcome goes out. */
const SEEN_LIT = 600

interface Props {
  dataset: Dataset
  session: Session
  /**
   * A copy of a real series to try other picks in, apart from the plan: its teams, format and pools are
   * the ones of that day, and the banner says where it comes from and how to leave.
   */
  practice?: { banner: ReactNode; game: number }
  /** The real series, to fill the example and to say who made each pick. A practice copy is one of them already. */
  replays?: KnownReplays
  /** The welcome asked for the example, and opened the five games of this role for it. */
  exampleIn?: Role | null
  /** The example is loading, or what it was asked for is not there any more. */
  onExample?: () => void
}

/** What can open the view of one role, by its id. */
type Opener = 'see-role' | 'see-games'

const NO_REPLAYS: KnownReplays = { kind: 'ready', series: [] }

export function RunwayScreen({ dataset, session, practice, replays = NO_REPLAYS, exampleIn = null, onExample }: Props) {
  const { planner, invented } = dataset
  const { history, dispatch, focus, setFocus, pool } = session
  const { game: selectedGame, setGame: setSelectedGame } = session
  const { turn: chosenTurn, setTurn: setChosenTurn, skipBans } = session
  /** What has just happened. The same words again are another message, so each one has a number. */
  const [lastMessage, setMessage] = useState<{ text: string; id: number; in: Role | null } | null>(null)
  const messages = useRef(0)
  /** The role that is seen game by game, in the place of the ten runways. The address has it, so Back leaves it. */
  const address = useRoleAddress()
  const openRole = practice ? null : address
  const say = (text: string | null) => setMessage(text === null ? null : { text, id: ++messages.current, in: openRole })
  /** The example of the welcome is on its way to the five games that are on the screen. */
  const isExpected = exampleIn !== null && openRole !== null
  /** What was said of a place is not said in another. */
  const message = isExpected ? { text: LOADING_COPY, id: 0 } : lastMessage?.in === openRole ? lastMessage : null
  const [hovered, setHovered] = useState<Focus | null>(null)
  const [lastWave, setWave] = useState<Wave | null>(null)
  /** The champion that is pressed in the view of one role. */
  const [lastPressed, setLastPressed] = useState<{ role: Role; championId: string } | null>(null)
  const pressed = lastPressed && lastPressed.role === openRole ? lastPressed.championId : null
  const setPressed = (championId: string | null) => setLastPressed(championId !== null && openRole ? { role: openRole, championId } : null)
  const isStill = useReducedMotion()
  /** What opened the view of one role from here. Null for who came with its address. */
  const opener = useRef<Opener | null>(null)
  /** The step back out of the view was asked for, and has not arrived yet. */
  const isGoingBack = useRef(false)
  /** The keyboard goes to the title when the view opens, and back to what opened it when it closes, also with Back. */
  const seenRole = useRef(openRole)
  useEffect(() => {
    const before = seenRole.current
    seenRole.current = openRole
    if (before === openRole) return
    isGoingBack.current = false
    // From one role to another the keyboard stays on the switch, and the page where it is.
    if (before !== null && openRole !== null) return
    // Whatever opened it, the ten runways were here: they are one step back.
    if (openRole) opener.current ??= 'see-role'
    window.scrollTo(0, 0)
    if (openRole) return document.querySelector<HTMLElement>('.headline h1')?.focus({ preventScroll: true })
    const from = document.getElementById(opener.current ?? 'see-role') ?? document.querySelector<HTMLElement>('.bar__screens [aria-current]')
    opener.current = null
    if (document.activeElement === document.body) from?.focus({ preventScroll: true })
  }, [openRole])
  useOneClick(openRole === null ? 'ten runways' : 'one role')
  /** Whose champions to practice are being marked, until the panel is about something else. */
  const [marking, setMarking] = useState<{ side: Side; role: Role; championId: string } | null>(null)
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** Where the mouse was when something else was chosen. While it rests there, it shows nothing. */
  const restsAt = useRef(focus?.kind === 'champion' ? pointerPlace() : null)
  const panel = useRef<HTMLElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const mainAction = useRef<HTMLButtonElement>(null)
  const cameFromSearch = useRef(false)
  /**
   * Finds what gets the keyboard focus once the update that asks for it is on the page. It goes in that same
   * update: something else that arrives in the same moment, like the bans, would look for it too soon.
   */
  const [toFocus, setToFocus] = useState<{ find: () => HTMLElement | null } | null>(null)
  const focusNext = (find: () => HTMLElement | null) => setToFocus({ find })
  useEffect(() => {
    toFocus?.find()?.focus({ preventScroll: true })
  }, [toFocus])
  useEffect(() => {
    if (focus?.kind === 'champion') {
      // Out from under the draft, or from under the panel of a phone.
      const light = document.querySelector('.light__button[aria-pressed="true"]')
      light?.scrollIntoView({ block: 'nearest' })
    } else if (focus?.kind === 'pool' && !hasSidePanel()) {
      // On a phone the editor opens at the top: what it lights goes right under it.
      document.querySelector(`[data-lane="${focus.side}-${focus.role}"]`)?.scrollIntoView({ block: 'end' })
    }
  }, [focus])

  const plan = history.present
  const { series, teams } = plan
  const bans = useBans(dataset, practice !== undefined)
  const wave = waveOn(lastWave, plan)
  const game = Math.min(selectedGame, series.games.length - 1)
  const draft = series.games[game]!
  const { teams: roster } = session
  const lineups = useMemo(() => lineupsOf(roster, { teams }), [roster, teams])
  const contested = useMemo(() => contestedOf(lineups), [lineups])
  const conflicts = useMemo(() => conflictsOf(series), [series])
  const champions = useMemo(
    () => new Map(planner.champions.map((champion) => [champion.id, champion])),
    [planner],
  )
  const championName = (id: string) => champions.get(id)?.name ?? 'Unknown champion'

  /** The real series that would fill this plan with the lineups of now, and the one that filled it, if any did. */
  const real = useMemo(
    () => (replays.kind === 'ready' ? seriesToLoad(replays.series, teams, lineups) : null),
    [replays, teams, lineups],
  )
  /** What the example would be: with nothing planned, the view of one role is already in its order. */
  const upcoming = useMemo(
    () => (openRole && replays.kind !== 'waiting' ? exampleSeries(lineups, series.format, real) : undefined),
    [openRole, replays, lineups, series.format, real],
  )
  const origin = useMemo(() => originOf(plan, replays), [plan, replays])
  /** Who makes each pick. Nothing on the screen names anybody without asking here. */
  const who = useMemo(() => picksOf(origin, series, lineups), [origin, series, lineups])

  /** Every runway of every game: views[game][side][lane]. */
  const views = useMemo(() => allRunways(series, lineups), [series, lineups])
  const reference = useMemo(() => referenceOf(planner), [planner])
  /** What would be left of each runway in each game: aheads[side][lane][game]. Nothing in a practice copy. */
  const aheads = useMemo(() => {
    if (!planner.lookAhead) return null
    const of = (side: Side) =>
      ROLES.map((_, lane) => lookAhead(reference, series, views.map((view) => view[side][lane]!)))
    return { us: of('us'), them: of('them') }
  }, [planner, reference, series, views])
  const states = useMemo(
    () => draftStates(series.games[game]!, game, playedBefore(series, game)),
    [series, game],
  )
  const stateOf = (championId: string): LightState => {
    const state = states.get(championId) ?? { kind: 'available' }
    return state.kind === 'used' && state.game === game ? { kind: 'picked' } : state
  }
  const slotOf = (championId: string) => draft.slots.findIndex((slot) => slot?.championId === championId)
  const viewOf = (side: Side, role: Role) =>
    views[game]![side].find((view) => view.starter.role === role)!

  /** What the draft waits for: the turn of the coach, or the one marked as next. */
  const next = chosenTurn ?? nextTurn(draft, { skipBans })
  const nextBan = next !== null && TURNS[next]!.kind === 'ban' ? turnSide(next, draft.firstPick) : null

  useEffect(() => {
    if (!lastWave) return
    const timer = setTimeout(() => setWave(null), WAVE_LENGTH)
    return () => clearTimeout(timer)
  }, [lastWave])

  const hover = (next: Focus | null, by: 'pointer' | 'keyboard') => {
    if (by === 'pointer') {
      if (restsAt.current === pointerPlace()) return
      restsAt.current = null
      // The panel never changes under the keyboard: its main button would be about another champion.
      if (isInUse(panel.current)) return
    }
    clearTimeout(hoverTimer.current)
    hoverTimer.current = setTimeout(() => setHovered(next), HOVER_DELAY)
  }

  /** Choosing something wins over looking at anything, also over what was about to be shown. */
  const stopLooking = () => {
    clearTimeout(hoverTimer.current)
    setHovered(null)
    restsAt.current = pointerPlace()
  }
  const select = (next: Focus | null) => {
    stopLooking()
    setMarking(null)
    setFocus(next)
  }

  /** What a pick or a ban did, and also that it was the last one of its game. */
  const sayPlaced = (after: Series, text: string, undo = '') => {
    const isLast =
      !practice && nextTurn(draft, { skipBans }) !== null && nextTurn(after.games[game]!, { skipBans }) === null
    say(isLast ? `${completeCopy(game)} ${text}` : `${text}${undo}`)
  }

  /** Any change of the plan. What was selected no longer applies. */
  const change = (
    action: PlanAction,
    next: Focus | null = null,
    origin: Wave['origin'] = null,
    pace: Pace = 'lanes',
  ) => {
    const before = { series, example: plan.example, lineups, who, pace }
    setWave({ id: (lastWave?.id ?? 0) + 1, before: views, teams, origin, plan: before })
    setChosenTurn(null)
    say(null)
    select(next)
    dispatch(action)
  }

  /** Going back and forth while a pool is open keeps it open, and so does the list to practice from. */
  const step = (type: 'undo' | 'redo') => {
    const to = type === 'undo' ? history.past.at(-1) : history.future[0]
    const isOnlyPool =
      to !== undefined && to.crew !== plan.crew && to.series === plan.series && to.teams === plan.teams && to.twin === plan.twin
    // What is behind the view of one role stays as it was.
    const stays = openRole !== null || focus?.kind === 'pool' || (focus?.kind === 'runway' && isOnlyPool)
    change({ type }, stays ? focus : null)
    if (stays && marking) {
      setMarking(marking)
      focusNext(() => markButton(marking.championId))
    }
  }

  /** The keyboard stays on a champion that changes place in the list, or on what it is folded in. */
  const markButton = (championId: string) => {
    if (document.activeElement !== document.body) return null
    const button = document.querySelector<HTMLElement>(`[data-practice="${CSS.escape(championId)}"]`)
    if (button?.checkVisibility()) return button
    return document.querySelector<HTMLElement>('.to-practice__more > summary') ?? document.querySelector<HTMLElement>('.card__close')
  }

  /**
   * A champion to practice, or not any more, from the panel of the player, which stays as it was.
   */
  const mark = (side: Side, role: Role, championId: string, isMarked: boolean) => {
    const crew = pool.edited(side, role, championId, isMarked ? 'practice' : 'remove')
    change({ type: 'crew', crew }, { kind: 'runway', side, role }, { side, role })
    setMarking({ side, role, championId })
    say(markedCopy(championName(championId), isMarked))
    focusNext(() => {
      // On a phone the panel is over the runway: the new light comes out of it.
      if (!hasSidePanel()) {
        document.querySelector(`[data-lane="${side}-${role}"] [data-light="${CSS.escape(championId)}"] button`)?.scrollIntoView({ block: 'nearest' })
      }
      return markButton(championId)
    })
  }

  /** A change that throws picks or bans away says how many, and how to get them back. */
  const discard = (
    action: PlanAction,
    what: string,
    games = series.games,
    also?: { notes: boolean; twin: boolean },
    { next = null, origin = null, pace }: { next?: Focus | null; origin?: Wave['origin']; pace?: Pace } = {},
  ) => {
    change(action, next, origin, pace)
    say(removedCopy(what, countPlaced(games), also))
    // The button that was pressed can be off now, and this is the one that takes it back.
    focusNext(() =>
      document.activeElement === document.body || document.activeElement?.matches(':disabled')
        ? document.querySelector<HTMLElement>('.bar__step:not(:disabled)')
        : null,
    )
  }

  /**
   * Fills the series, and goes to what it has to say: the game of the headline, with the panel of that player where
   * there is room for it. Asked for from the list of a player, it is about that one, and the list stays open.
   */
  const fill = (role: Role | null) => {
    const filled = exampleSeries(lineups, series.format, real)
    const first = role ? alertOf(filled, starterOf(lineups, 'us', role), 'us') : headline(filled, lineups)
    const alert = first && 'game' in first ? { ...first, side: first.runway.side, role: first.runway.starter.role } : null
    const lost = exampleState(plan) === 'original' ? [] : series.games
    if (alert || !role) setSelectedGame(alert?.game ?? 0)
    discard({ type: 'example', series: filled }, 'Example loaded', lost, undefined, {
      next: role
        ? { kind: 'runway', side: 'us', role }
        : alert && hasSidePanel() && openRole === null
          ? { kind: 'runway', side: alert.side, role: alert.role }
          : null,
      origin: alert,
      // In the view of one role everything goes out from the first game to the last, and nobody leaves it.
      ...(openRole !== null && { pace: 'rows' as const }),
    })
    if (replays.kind === 'failed') setFellBack(filled)
    if (role) {
      // The link that was pressed is gone: the keyboard goes on from the first champion.
      focusNext(() => (document.activeElement === document.body ? document.querySelector<HTMLElement>('.drill__mark') : null))
    } else if (alert && !hasSidePanel() && openRole === null) {
      focusNext(() => {
        document.querySelector(`[data-lane="${alert.side}-${alert.role}"]`)?.scrollIntoView({ block: 'center' })
        return null
      })
    }
  }

  /**
   * The example waits for the real series: which one it is, or that there is none, is not known before. Until then a
   * second press does nothing. What it was asked for has to be there when it comes.
   */
  /** The example of the rule, loaded because the real series could not be looked at: its notice says so. */
  const [fellBack, setFellBack] = useState<Series | null>(null)
  const [pending, setPending] = useState<{ teams: Plan['teams']; games: Series['games']; role: Role | null } | null>(null)
  const loadExample = (role: Role | null = null) => {
    onExample?.()
    if (pending) return
    if (replays.kind === 'ready') return fill(role)
    if (replays.kind === 'failed') replays.retry()
    setPending({ teams, games: series.games, role })
    say(LOADING_COPY)
  }
  const settlePending = useEffectEvent(() => {
    if (!pending) return
    setPending(null)
    // Another format has the same games, more or fewer of them, and other pools fill them with other picks.
    const isSame = pending.teams === teams && series.games.every((draft, index) => (pending.games[index] ?? draft) === draft)
    if (isSame) fill(pending.role)
    else say(CANCELLED_COPY)
  })
  useEffect(() => {
    if (!pending || replays.kind === 'waiting') return
    const timer = setTimeout(() => settlePending())
    return () => clearTimeout(timer)
  }, [pending, replays])

  /**
   * The example of the welcome. In the five games of a role it waits for what puts every column in its place, which is
   * the series and the games of the player, and then for a look at them: the lights that go out have to be seen lit.
   */
  const takeExample = useEffectEvent(() => loadExample())
  const { loadOwnGames } = dataset
  const roleOfExample = upcoming ? roleToSee(upcoming, lineups).role : null
  const playerOfRole = openRole && starterOf(lineups, 'us', openRole).playerId
  useEffect(() => {
    if (!exampleIn || (openRole !== null && replays.kind === 'waiting')) return
    // The welcome opened it before the series was here to say which role it is about.
    if (openRole === exampleIn && roleOfExample && roleOfExample !== openRole) return showRole(roleOfExample, true)
    let timer: ReturnType<typeof setTimeout> | undefined
    let isCurrent = true
    const take = () => {
      if (isCurrent) timer = setTimeout(() => takeExample(), openRole && !isStill ? SEEN_LIT : 0)
    }
    if (playerOfRole) loadOwnGames(playerOfRole).then(take, take)
    else take()
    return () => {
      isCurrent = false
      clearTimeout(timer)
    }
  }, [exampleIn, openRole, roleOfExample, playerOfRole, replays.kind, isStill, loadOwnGames])

  const onTeam = (side: Side, index: number) => {
    setPressed(null)
    // It was for the other matchup.
    onExample?.()
    discard({ type: 'team', side, index }, 'New matchup', series.games, {
      notes: plan.notes !== undefined,
      twin: plan.twin !== undefined,
    })
  }

  const openVersion = (to: Version) => {
    if (to === versionOf(plan)) return
    change({ type: 'version', to })
    const name = `Plan ${to.toUpperCase()}`
    say(plan.twin ? `${name} is open.` : `${name} is open. It starts as a copy of Plan A.`)
  }

  const goTo = (index: number) => {
    if (index >= series.games.length) return
    setWave(null)
    stopLooking()
    setSelectedGame(index)
    setChosenTurn(null)
    say(null)
    setFocus((current) => (current?.kind === 'champion' ? null : current))
  }

  /** To a pick that is in the way of something else, with its panel open: there it can be taken out. */
  const goToPick = (to: { game: number; slot: number }) => {
    const { firstPick, slots } = series.games[to.game]!
    const { championId, role } = slots[to.slot]!
    goTo(to.game)
    select({ kind: 'champion', championId, side: turnSide(to.slot, firstPick), role })
    focusNext(() => {
      const turn = document.querySelector<HTMLElement>(`[data-slot="${to.slot}"] .turn__main`)
      if (!hasSidePanel()) turn?.scrollIntoView({ block: 'start' })
      return turn
    })
  }

  /** A pick asked for by its name, also while the draft waits for a ban. */
  const playAction = (side: Side, role: Role | null, championId: string): Action =>
    mainActionOf(draft, nextBan ? null : next, { side, role, championId })
  const banAction = (side: Side, championId: string): Action => ({
    kind: 'ban',
    side,
    role: null,
    championId,
    ...(nextBan === side && { slot: next! }),
  })

  const act = (action: Action) => {
    const result = apply(series, game, action)
    const { side, role, championId, kind } = action
    if (!result.ok) {
      say(refusalCopy(result.reason, role ? who(game, side, role) : ''))
      return
    }
    const picker: Focus | null = role && hasSidePanel() ? { kind: 'runway', side, role } : null
    const from = role ?? whoPlays(side, championId) ?? 'mid'
    change({ type: 'series', series: result.series }, picker, { side, role: from })
    const name = championName(championId)
    const last = game === series.games.length - 1
    const out = last ? `${name} is picked.` : `${name} is gone for both teams from Game ${game + 2}.`
    sayPlaced(result.series, kind === 'ban' ? `${name} is out for Game ${game + 1}.` : out)
  }

  const remove = (slot: number) => {
    const { championId, role } = draft.slots[slot]!
    const side = turnSide(slot, draft.firstPick)
    const origin = { side, role: role ?? whoPlays(side, championId) ?? 'mid' }
    change({ type: 'series', series: clearSlot(series, game, slot) }, null, origin)
    say(`${championName(championId)} is back.`)
  }

  /** Who would play a champion that was not chosen on a runway. Null when nothing tells. */
  const whoPlays = (side: Side, championId: string) =>
    likelyRole(draft, lineups, side, championId, champions.get(championId))

  /** First activation selects. The second one does what the main button of the panel says. */
  const activate = (pressed: Focus) => {
    // What another screen asked for and cannot be done was not chosen here: the first press only looks.
    const again = sameFocus(focus, pressed) && !(focus?.kind === 'champion' && focus.note)
    if (!again) {
      cameFromSearch.current = false
      say(null)
      select(pressed)
    } else if (pressed.kind === 'champion' && stateOf(pressed.championId).kind === 'available') {
      act(mainActionOf(draft, next, pressed))
    } else {
      select(null)
    }
  }

  const choose = (championId: string) => {
    const side = next === null ? 'us' : turnSide(next, draft.firstPick)
    cameFromSearch.current = true
    focusNext(() => mainAction.current)
    say(null)
    select({ kind: 'champion', championId, side, role: whoPlays(side, championId) })
  }

  /** Closing a panel leaves the keyboard on the runway that it was about. */
  const closePanel = () => {
    if (focus) settle(focus.side, focus.role)
    select(null)
  }

  /** The button that had the focus is gone after an action of the panel. */
  const settle = (side: Side, role: Role | null) => {
    focusNext(() => (cameFromSearch.current || role === null ? search.current : laneButton(side, role)))
  }

  /** Why the opponent does not do in an empty turn what it really did. Null for any other turn. */
  const lostAt = (slot: number): string | null => {
    const lost = lostTurn(origin, series, game, slot)
    return lost && lostCopy(lost, { game, slot }, lineups, championName, who)
  }
  const onTurn = (slot: number) => {
    const placement = draft.slots[slot]
    if (placement) {
      const side = turnSide(slot, draft.firstPick)
      const role = placement.role ?? whoPlays(side, placement.championId)
      setChosenTurn(null)
      select({ kind: 'champion', championId: placement.championId, side, role })
    } else if (slot === chosenTurn) {
      setChosenTurn(null)
    } else {
      setChosenTurn(slot)
      if (lostAt(slot)) say(lostAt(slot))
      if (focus?.kind !== 'champion') search.current?.focus()
    }
  }

  const { drag, start } = useDrag(({ championId, role }, slot) => {
    const side = turnSide(slot, draft.firstPick)
    act(
      TURNS[slot]!.kind === 'ban'
        ? { ...banAction(side, championId), slot }
        : { ...playAction(side, role, championId), slot },
    )
  })

  /** The list for a pick of the rival. A practice copy has the pools of another day, so not there. */
  const { ghost } = session
  const ghostIsOn = ghost.on && !practice
  const waiting = useMemo(() => ghostTurn(series, game, 'them', next), [series, game, next])
  const likely = useMemo(
    () =>
      ghostIsOn && ghost.data && waiting.kind === 'pick'
        ? candidates(waiting.open, waiting.gone, ghost.data.roles)
        : [],
    [ghostIsOn, ghost.data, waiting],
  )
  /** It opens far below on a small screen: it comes into view, and the keyboard goes with it. */
  const toggleGhost = () => {
    const target = ghost.on ? 'ghost-toggle' : 'ghost-title'
    select(null)
    ghost.toggle()
    focusNext(() => {
      const element = document.getElementById(target)
      if (!hasSidePanel()) element?.scrollIntoView({ block: ghost.on ? 'center' : 'start' })
      return element
    })
  }
  useShortcuts({
    // In the view of one role every game is there, and neither the search nor the draft is.
    ...(openRole === null && { game: goTo, search: () => search.current?.focus() }),
    undo: () => history.past.length > 0 && step('undo'),
    redo: () => history.future.length > 0 && step('redo'),
    escape: () => {
      if (openRole !== null) {
        if (pressed === null) return closeRole()
        setPressed(null)
        // The answers go with it, and one of them could have the keyboard.
        return focusNext(() =>
          document.activeElement === document.body ? document.querySelector<HTMLElement>(`[data-champion="${CSS.escape(pressed)}"]`) : null,
        )
      }
      if (!focus && chosenTurn === null && ghostIsOn) return toggleGhost()
      // Like Close and Done, unless the keyboard is on something that stays.
      if (isLeaving(panel.current)) closePanel()
      else select(null)
      setChosenTurn(null)
    },
  })

  const seeRole = (role: Role, from: Opener) => {
    stopLooking()
    setWave(null)
    setPressed(null)
    opener.current = from
    showRole(role, false)
  }
  const switchRole = (role: Role) => {
    setWave(null)
    showRole(role, true)
  }
  const closeRole = () => {
    // It takes a moment: with a double click the second step would leave the app.
    if (isGoingBack.current) return
    setWave(null)
    // It is one step back for who came from the ten runways, and for who came from a link there is none.
    if (!opener.current) return leaveRole()
    isGoingBack.current = true
    window.history.back()
  }
  /** What the staff says of an unlit champion. It is a note like the ones of the pool, and leaves everything in place. */
  const answerFor = (role: Role, championId: string, answer: Answer) => {
    const starter = starterOf(lineups, 'us', role)
    const isNew = !starter.lights.some((light) => light.championId === championId)
    const full = answer !== null && isNew ? fullCopy(starter) : null
    if (full) return say(full)
    const crew = pool.edited('us', role, championId, answer === null ? 'remove' : answer === 'added' ? 'add' : 'practice')
    change({ type: 'crew', crew }, focus, { side: 'us', role })
    say(answeredCopy(championName(championId), starter.player ?? ROLE_NAMES[role], answer))
  }

  const letThemPick = () => {
    const drawn = drawOne(likely, Math.random())
    if (!drawn || waiting.kind !== 'pick') return
    const { championId, roles } = drawn
    const { role } = roles[0]!
    const result = apply(series, game, { kind: 'pick', side: 'them', role, championId, slot: waiting.slot })
    if (!result.ok) return
    change({ type: 'series', series: result.series }, null, { side: 'them', role })
    const { player } = viewOf('them', role).starter
    sayPlaced(result.series, drawnCopy(lineups.them.name, championName(championId), player, role), ' Undo takes it back.')
  }

  // Looking is enough to see the cost. Only where the panel fits next to the runways.
  // Not while a pool is being written: the box would go away with what was typed.
  const writing = focus?.kind === 'pool' ? focus : null
  const seen = hovered && !drag && !writing && !marking && hasSidePanel() ? hovered : null
  const looking = seen ?? focus
  /** To what was chosen or, when nothing was, to what the panel shows. */
  const goBack = () => {
    select(focus ?? seen)
    // Not every button of one champion is there for another.
    focusNext(() =>
      document.activeElement === document.body ? document.querySelector<HTMLElement>('.card__close') : null,
    )
  }
  useChoice(panel, seen && goBack)
  const champion = looking?.kind === 'champion' ? looking : null
  // Another team or role for the same champion is a choice inside its panel: it stays where it was.
  useFromTop(
    panel,
    champion
      ? `${champion.championId} ${game} ${stateOf(champion.championId).kind}`
      : looking ? `${looking.kind} ${looking.side} ${looking.role}` : '',
  )
  const main = champion && mainActionOf(draft, next, champion)
  const attempt = main && apply(series, game, main)
  const previews =
    attempt?.ok && !wave && champion && stateOf(champion.championId).kind === 'available'
      ? allRunways(attempt.series, lineups)
      : null
  const chance = (options: number) => chanceAt(planner.curve, options)
  /** What the opponent does with a champion of ours, said before it is picked. Not once it is gone. */
  const warningOf = (championId: string) => {
    if (practice || bans.kind === 'waiting') return null
    if (bans.kind === 'failed') return { text: uncheckedCopy(lineups.them.name), isBan: false, retry: bans.retry }
    const { scout } = bans
    const found = banWarning(scout, teams.them, championId)
    if (found) return { text: found.text, isBan: true }
    const few = fewGamesCopy(scout, teams.them)
    return few === null ? null : { text: few, isBan: false }
  }
  /** Its pick, when that is what is in the way: in an earlier game, or in this one for who came to ban it. */
  const pickedAt = champion && pickOf(series, game, champion.championId)
  const isInTheWay = pickedAt && (pickedAt.game < game || champion.note !== undefined)

  /** A list that is being written is not a short pool yet: its alert waits until it closes. */
  const isQuiet = ({ side, starter, record }: Runway) =>
    side === writing?.side && starter.role === writing.role && record !== 'known'
  const calm = (view: Runway): Runway =>
    isQuiet(view) && view.level !== 'unknown' ? { ...view, level: 'clear' } : view
  const title = headlineCopy(headline(series, lineups, isQuiet), lineups, planner, chance, {
    nameBoth: practice !== undefined,
  })
  /** Whose five games the button of the headline opens. */
  const toSee = roleToSee(series, lineups, isQuiet)
  const conflict = conflicts[0]
  // A practice copy is one game of a series that was played: there is nothing to go on to.
  const isComplete = next === null && !practice
  /** A complete draft says so while there is nothing newer to say. */
  const said = message?.text ?? (isComplete ? completeCopy(game) : null)
  const isLastGame = game === series.games.length - 1
  const isBlank = isBlankSeries(series)
  const notice = plan.example === fellBack && plan.series === fellBack && fellBack ? FAILED_COPY : noticeCopy({ plan, lineups, replays, invented })

  /** Not enough width for every button in one line, and not a phone, where they have lines of their own. */
  const isLaptop = useMatch('(760px <= width < 1440px)')
  const resetButton = (
    <button
      type="button"
      className="button"
      title="Picks and bans only. Your pools and lineups stay."
      disabled={isBlank}
      onClick={() => discard({ type: 'reset-series' }, 'The series is empty')}
    >
      Reset series
    </button>
  )

  const shown = writing
    ? views.map((view): GameViews => ({ us: view.us.map(calm), them: view.them.map(calm) }))
    : views

  /** What to practice is only for our five: a coach does not decide it for the opponent. */
  const practiceList = (role: Role) => {
    const runway = viewOf('us', role)
    const list = practiceOf({ series, lineups, champions: planner.champions, side: 'us', role })
    return (
      list && (
        <OurPlayer
          key={`${role} ${runway.starter.playerId}`}
          {...{ runway, lineups, planner, list, championName, who, game }}
          length={series.games.length}
          games={views.map((view) => view.us.find(({ starter }) => starter.role === role)!)}
          pool={{
            name: runway.lights.length > 0 || runway.edited ? 'Edit this pool' : 'Add champions',
            onOpen: () => setFocus({ kind: 'pool', side: 'us', role }),
          }}
          onAllGames={() => seeRole(role, 'see-games')}
          loadOwnGames={dataset.loadOwnGames}
          onMark={(championId, isMarked) => mark('us', role, championId, isMarked)}
          onExample={isBlank ? { name: real ? `Load ${lineups.them.name}'s real series` : 'Load the example series', onLoad: () => loadExample(role) } : undefined}
        />
      )
    )
  }
  /** Marked while that team was ours, or in the plan of somebody else. It stays lit, and can be taken off. */
  const markedForThem = (role: Role) => {
    const marks = viewOf('them', role).starter.lights.filter((light) => light.practice)
    return (
      marks.length > 0 && (
        <MarkedForRival
          marks={marks.map((light) => light.championId)}
          championName={championName}
          onMark={(championId) => mark('them', role, championId, false)}
        />
      )
    )
  }

  /** The wave leaves the runway that acted and reaches the others lane by lane. */
  const delayOf = (side: Side, index: number) => {
    const origin = wave?.origin
    if (!origin) return STEP * index
    const distance = Math.abs(index - ROLES.indexOf(origin.role))
    return STEP * (distance + (side === origin.side ? 0 : 1))
  }

  if (openRole && !practice) {
    /**
     * While a whole series goes out, the words are still the ones of before: the new ones would tell the end. They are
     * the same as over the ten runways, only of this role.
     */
    const kept = wave?.plan?.pace === 'rows' && !isStill ? wave.plan : null
    const at = kept ?? { series, lineups }
    const ours = starterOf(at.lineups, 'us', openRole)
    // The list of somebody without a record is still being written here: its alert waits for the ten runways.
    const alert = recordOf(ours) === 'known' ? alertOf(at.series, ours, 'us') : null
    const said = alert
      ? headlineCopy({ kind: alert.runway.level as 'low' | 'critical', ...alert, unknown: [] }, at.lineups, planner, chance)
      : calmCopy(
          (kept ? wave!.before : views).map((view) => view.us.find(({ starter }) => starter.role === openRole)!),
          isBlankSeries(at.series),
          planner,
        )
    const above = kept ? noticeCopy({ plan: { teams, ...kept }, lineups: kept.lineups, replays, invented }) : notice
    const load = isBlank && !isExpected && (
      <button type="button" className="button button--main" aria-disabled={pending !== null} onClick={() => loadExample()}>
        {real ? `Load ${lineups.them.name}'s real series` : 'Load example'}
      </button>
    )
    return (
      <div className="screen screen--role">
        <TopBar
          screen="runway"
          matchup={{ teams: roster, selected: plan.teams, onTeam }}
          tools={<Steps past={history.past.length} future={history.future.length} onStep={step} />}
        >
          <div className="bar__format bar__roles" role="group" aria-label="Role">
            {ROLES.map((role) => (
              <button key={role} type="button" aria-pressed={role === openRole} onClick={() => role !== openRole && switchRole(role)}>
                {ROLE_NAMES[role]}
              </button>
            ))}
          </div>
        </TopBar>
        <div className="notices">
          {invented && (
            <p className="notice">
              <strong>Invented data.</strong> Not real.
            </p>
          )}
          <SavedNotice {...{ session, planner }} />
          {above ? <ExampleNotice notice={above} isShort /> : <p className="notice notice--place" aria-hidden="true">&nbsp;</p>}
        </div>
        <div className="headline">
          <h1 tabIndex={-1}>{said.title}</h1>
          <p>{said.detail}</p>
          <div className="headline__actions">
            {load && <span className="headline__load">{load}</span>}
            <button type="button" className="button" onClick={closeRole}>
              {CLOSE_COPY}
            </button>
          </div>
        </div>
        <OneRole
          key={starterOf(lineups, 'us', openRole).playerId}
          role={openRole}
          {...{ series, lineups, planner, championName, who, isBlank, pressed }}
          loadOwnGames={dataset.loadOwnGames}
          orderBy={isBlank || isExpected ? upcoming : undefined}
          isUndecided={(isBlank || isExpected) && replays.kind === 'waiting'}
          isSettling={kept !== null}
          before={wave?.plan ? { id: wave.id, ...wave.plan } : null}
          onPress={(championId) => {
            say(null)
            setPressed(championId)
          }}
          onAdd={() => {
            select({ kind: 'pool', side: 'us', role: openRole })
            closeRole()
          }}
          onAnswer={(championId, answer) => answerFor(openRole, championId, answer)}
          full={fullCopy(starterOf(lineups, 'us', openRole))}
          message={message}
        />
        <Credits />
      </div>
    )
  }

  return (
    <div className={`screen ${practice ? 'screen--practice' : ''}`}>
      <div className="screen__top">
        <TopBar
          screen={practice ? 'replay' : 'runway'}
          matchup={
            practice
              ? undefined
              : {
                  teams: roster,
                  selected: plan.teams,
                  onTeam,
                }
          }
          tools={
            <>
              <Steps past={history.past.length} future={history.future.length} onStep={step} />
              {!practice && (
                <>
                  {isLaptop ? <Menu name="More">{resetButton}</Menu> : resetButton}
                  {real ? (
                    <button
                      type="button"
                      // The one thing to do with nothing planned. After it, one tool more.
                      className={`button ${isBlank ? 'button--main' : ''}`}
                      aria-label={`${LOAD_REAL}: ${lineups.them.name}, ${date(real.day)}`}
                      title={`${lineups.them.name}'s real picks and bans of ${date(real.day)}`}
                      onClick={() => loadExample()}
                    >
                      <span className="bar__load">{LOAD_REAL}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`button ${isBlank ? 'button--main' : ''}`}
                      aria-label="Load example series"
                      aria-disabled={pending !== null}
                      onClick={() => loadExample()}
                    >
                      <span className="bar__load">
                        Load example<span className="bar__rest"> series</span>
                      </span>
                    </button>
                  )}
                </>
              )}
            </>
          }
        >
          {!practice && (
            <div className="bar__format" role="group" aria-label="Series format">
              {(['bo3', 'bo5'] as const).map((format) => (
                <button
                  key={format}
                  type="button"
                  aria-pressed={series.format === format}
                  onClick={() =>
                    discard(
                      { type: 'format', format },
                      'Games 4 and 5 are gone',
                      series.games.slice(GAMES[format]),
                    )
                  }
                >
                  {FORMATS[format]}
                </button>
              ))}
            </div>
          )}
        </TopBar>

        <div className="notices">
          {practice?.banner}
          {invented && !practice && (
            <p className="notice">
              <strong>Invented data.</strong>{' '}
              {notice || conflict
                ? 'Not real.'
                : 'These teams, players and numbers are made up. To see real ones, build them from your own copy of the match data, as the README explains.'}
            </p>
          )}
          {!practice && <SavedNotice {...{ session, planner }} />}
          {notice && <ExampleNotice notice={notice} />}
          {conflict && (
            <p className="notice notice--conflict" role="status">
              <strong>
                {championName(conflict.championId)} in Game {conflict.game + 1} no longer holds:
              </strong>{' '}
              played in Game {conflict.playedIn + 1}.
              {conflicts.length > 1 && ` And ${conflicts.length - 1} more.`}{' '}
              {conflict.game !== game && (
                <button type="button" className="link" onClick={() => goTo(conflict.game)}>
                  Go to Game {conflict.game + 1}
                </button>
              )}
            </p>
          )}
        </div>

        <div className={`headline ${title.title.length > LONG_TITLE ? 'headline--long' : ''}`}>
          <h1>{title.title}</h1>
          <p>
            {title.detail} {!practice && <NotHere coverage={planner.coverage} />}
          </p>
          {!practice && (
            <button
              id="see-role"
              type="button"
              className={`button button--small headline__see ${toSee.hasAlert ? 'button--main' : ''}`}
              aria-label={openCopy(toSee.role)}
              onClick={() => seeRole(toSee.role, 'see-role')}
            >
              See {ROLE_NAMES[toSee.role]}
              <span className="headline__rest"> game by game</span>
            </button>
          )}
        </div>

        <Stage
          {...{ lineups, planner, game, contested, championName, previews }}
          isBlank={isBlank && !practice}
          message={said}
          views={shown}
          aheadOf={(side, index) => aheads?.[side][index] ?? null}
          selected={focus}
          thatDayOf={(side, role) => pickerOf(origin, series, lineups, { game, side, role }).thatDay}
          broken={new Set(conflicts.map((other) => other.game))}
          waveOf={(side, index) =>
            wave && {
              id: wave.id,
              runway: wave.before[game]![side][index]!,
              games: wave.before.map((view) => view[side][index]!),
              delay: delayOf(side, index),
            }
          }
          before={
            !practice && (
              <>
                <VersionChoice plan={plan} onOpen={openVersion} />
                <button
                  id="ghost-toggle"
                  type="button"
                  className="button button--small"
                  aria-pressed={ghost.on}
                  title="Common picks of the league, to practice against. They are not the picks of this opponent."
                  onClick={toggleGhost}
                >
                  Ghost Draft: league picks
                </button>
              </>
            )
          }
          after={
            !practice && (
              <>
                <CompareButton
                  {...{ plan, lineups, planner }}
                  onDrop={() => {
                    change({ type: 'drop-twin' })
                    say('Only this plan is left. Undo brings the other one back.')
                  }}
                />
                <a className="button button--small" href={addressOf('flight-plan')}>
                  {titleOf('flight-plan')}
                </a>
              </>
            )
          }
          onGame={goTo}
          onActivate={activate}
          onDragStart={start}
          onHover={hover}
          onFill={practice ? undefined : (side, role) => select({ kind: 'pool', side, role })}
        />

        <aside
          ref={panel}
          className={`panel ${focus ? 'panel--open' : ''} ${writing ? 'panel--pool' : ''} ${panelSide(focus)}`}
        >
          {champion && main ? (
            <ChampionPanel
              focus={champion}
              name={championName(champion.championId)}
              game={game}
              lastGame={series.games.length - 1}
              action={main}
              slot={attempt?.ok ? attempt.slot : null}
              next={next}
              costs={costOf(series, lineups, game, main)}
              chance={chance}
              pain={
                contested.has(champion.championId)
                  ? painCopy(
                      painOf(series, lineups, game, champion.championId, planner.curve),
                      lineups,
                      championName(champion.championId),
                    )
                  : null
              }
              loadGames={dataset.loadGames}
              state={stateOf(champion.championId)}
              placed={TURNS[slotOf(champion.championId)]?.kind ?? null}
              lineups={lineups}
              views={views[game]!}
              championName={championName}
              draft={draft}
              windowDays={planner.windowDays}
              pros={champions.get(champion.championId)}
              warning={champion.side === 'us' && stateOf(champion.championId).kind !== 'used' ? warningOf(champion.championId) : null}
              spending={spendingCopy(
                planner,
                champion.championId,
                champion.role && viewOf(champion.side, champion.role).starter,
                series.games.length,
              )}
              play={apply(
                series,
                game,
                playAction(champion.side, champion.role, champion.championId),
              )}
              playCosts={costOf(
                series,
                lineups,
                game,
                playAction(champion.side, champion.role, champion.championId),
              )}
              ban={{
                us: apply(series, game, banAction('us', champion.championId)),
                them: apply(series, game, banAction('them', champion.championId)),
              }}
              onTarget={(side, role) => setFocus({ ...champion, side, role })}
              onPlay={() => {
                act(playAction(champion.side, champion.role, champion.championId))
                settle(champion.side, champion.role)
              }}
              onBan={(side) => {
                act(banAction(side, champion.championId))
                settle(champion.side, champion.role)
              }}
              picked={isInTheWay ? { game: pickedAt.game, onGo: () => goToPick(pickedAt) } : null}
              onRemove={() => {
                remove(slotOf(champion.championId))
                settle(champion.side, champion.role)
              }}
              onEdit={(side, role, edit) => {
                const crew = pool.edited(side, role, champion.championId, edit)
                change({ type: 'crew', crew }, champion, { side, role })
              }}
              onClose={closePanel}
              mainAction={mainAction}
            />
          ) : writing ? (
            <PoolEditor
              key={`${writing.side}-${writing.role}`}
              coverage={planner.coverage}
              runway={viewOf(writing.side, writing.role)}
              champions={planner.champions}
              championName={championName}
              onEdit={(championId, edit) => {
                const crew = pool.edited(writing.side, writing.role, championId, edit)
                change({ type: 'crew', crew }, writing, writing)
              }}
              onRestore={() =>
                change({ type: 'crew', crew: pool.restored(writing.side, writing.role) }, writing, writing)
              }
              onClose={closePanel}
            />
          ) : focus && focus.kind !== 'champion' ? (
            <RunwayPanel
              runway={viewOf(focus.side, focus.role)}
              game={game}
              picker={who(game, focus.side, focus.role)}
              isPlan={!practice}
              ahead={aheads?.[focus.side][ROLES.indexOf(focus.role)]}
              chance={chance}
              planner={planner}
              championName={championName}
              onPool={practice ? undefined : () => setFocus({ ...focus, kind: 'pool' })}
              practice={practice || focus.side === 'them' ? undefined : practiceList(focus.role)}
              marked={practice || focus.side === 'us' ? undefined : markedForThem(focus.role)}
              onClose={closePanel}
            />
          ) : ghostIsOn ? (
            <GhostPanel
              {...{ lineups, championName }}
              ghost={ghost.data}
              failed={ghost.failed}
              turn={waiting}
              list={likely}
              onLook={({ championId, roles }) => {
                if (waiting.kind === 'pick') setChosenTurn(waiting.slot)
                select({ kind: 'champion', championId, side: 'them', role: roles[0]!.role })
              }}
              onDraw={letThemPick}
              onNext={setChosenTurn}
              onRetry={ghost.retry}
              onClose={toggleGhost}
            />
          ) : (
            <Legend planner={planner} isLater={game > 0} />
          )}
        </aside>
      </div>

      <DraftBoard
        game={game}
        draft={draft}
        lineups={lineups}
        conflicts={conflicts}
        championName={championName}
        chosen={chosenTurn}
        next={next}
        dragging={drag !== null}
        over={drag?.over ?? null}
        onTurn={onTurn}
        warningOf={(id) => (bans.kind === 'ready' && !practice ? (banWarning(bans.scout, teams.them, id)?.short ?? null) : null)}
        message={said}
        messageId={message?.id}
        lostAt={(slot) => {
          const lost = lostTurn(origin, series, game, slot)
          return lost && { champion: championName(lost.championId), why: lostAt(slot)! }
        }}
        edit={{
          asPlayed: asPlayedCopy(origin, series, game),
          // Who picked first in a game that was played is a fact.
          onFirstPick:
            practice && game <= practice.game
              ? undefined
              : (side) => change({ type: 'series', series: setFirstPick(series, game, side) }, focus),
          more: practice ? undefined : '#first-selection',
          onRemove: remove,
          skipBans,
          onSkipBans: () => {
            setChosenTurn(null)
            say(null)
            session.setSkipBans(!skipBans)
          },
          onReset: () =>
            discard(
              { type: 'series', series: resetGame(series, game) },
              `Game ${game + 1} is empty`,
              [draft],
            ),
          done: !isComplete ? null : isLastGame ? (
            <a
              className="button button--small button--main draft__done"
              aria-label="Open the staff sheet"
              href={addressOf('flight-plan')}
            >
              <span className="draft__go">
                <span className="draft__more">Open the </span>staff sheet
              </span>
            </a>
          ) : (
            <button
              type="button"
              className="button button--small button--main draft__done"
              onClick={() => {
                goTo(game + 1)
                focusNext(() => document.querySelector<HTMLElement>('.games__game[aria-current]'))
              }}
            >
              Plan Game {game + 2}
            </button>
          ),
          search: (
            <ChampionSearch
              ref={search}
              champions={planner.champions}
              unavailable={(championId) => {
                const state = stateOf(championId)
                if (state.kind === 'used') return `Played in Game ${state.game + 1}`
                if (state.kind === 'banned') return 'Banned'
                if (state.kind === 'picked') return 'Picked'
                return hasGames(championId) ? null : NO_GAMES_COPY
              }}
              onChoose={choose}
              placeholder={
                chosenTurn === null ? 'Search champion' : `Champion for turn ${chosenTurn + 1}`
              }
            />
          ),
        }}
      />

      <Credits />

      {drag && (
        <span
          className="ghost"
          style={{ transform: `translate(${drag.x}px, ${drag.y}px)` }}
          aria-hidden="true"
        >
          {championName(drag.championId)}
        </span>
      )}
    </div>
  )
}
