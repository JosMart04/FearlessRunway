import { useEffect, useMemo, useRef, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import { hasGames, NO_GAMES_COPY } from '../../engine/champions.ts'
import { chanceAt } from '../../engine/curve.ts'
import {
  apply,
  contested as contestedOf,
  costOf,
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
import { headline } from '../../engine/headline.ts'
import { draftStates, teamRunways, type LightState, type Runway } from '../../engine/runway.ts'
import {
  clearSlot,
  GAMES,
  nextTurn,
  pickSlot,
  playedBefore,
  type Format,
  type Series,
} from '../../engine/series.ts'
import { ROLES, type Lineups, type Role, type Side } from '../../engine/types.ts'
import { Credits } from '../../ui/Credits.tsx'
import { pointerPlace } from '../../ui/pointer.ts'
import { TopBar } from '../../ui/TopBar.tsx'
import { PoolEditor } from '../pool/PoolEditor.tsx'
import { SavedNotice } from '../session/SavedNotice.tsx'
import { ChampionPanel } from './ChampionPanel.tsx'
import { ChampionSearch } from './ChampionSearch.tsx'
import {
  exampleCopy,
  headlineCopy,
  painCopy,
  refusalCopy,
  removedCopy,
  ROLE_NAMES,
} from './copy.ts'
import { DraftBoard } from './DraftBoard.tsx'
import { sameFocus, type Focus } from './focus.ts'
import { Lane } from './Lane.tsx'
import { Legend } from './Legend.tsx'
import { exampleState, lineupsOf, type PlanAction } from './plan.ts'
import { RunwayPanel } from './RunwayPanel.tsx'
import { useDrag } from './useDrag.ts'
import type { Session } from './useSession.ts'
import { useShortcuts } from './useShortcuts.ts'
import { STEP, WAVE_LENGTH, waveOn, type GameViews, type Wave } from './wave.ts'
import './RunwayScreen.css'

const FORMATS: Record<Format, string> = { bo3: 'Bo3', bo5: 'Bo5' }

/** Room for the panel next to the runways. On smaller screens it covers them. */
const hasSidePanel = () => window.matchMedia('(width >= 1200px)').matches

/** Long enough to cross the runways without lighting up everything on the way. */
const HOVER_DELAY = 70

const allRunways = (series: Series, lineups: Lineups): GameViews[] =>
  series.games.map((_, game) => ({
    us: teamRunways(series, game, 'us', lineups),
    them: teamRunways(series, game, 'them', lineups),
  }))

export function RunwayScreen({ dataset, session }: { dataset: Dataset; session: Session }) {
  const { planner, invented } = dataset
  const { history, dispatch, focus, setFocus, pool } = session
  const { game: selectedGame, setGame: setSelectedGame } = session
  const { turn: chosenTurn, setTurn: setChosenTurn } = session
  const [message, setMessage] = useState<string | null>(null)
  const [hovered, setHovered] = useState<Focus | null>(null)
  const [lastWave, setWave] = useState<Wave | null>(null)
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** Arriving from Scout with a champion open: the pointer rests on whatever light is there. */
  const restsAt = useRef(focus?.kind === 'champion' ? pointerPlace() : null)
  const search = useRef<HTMLInputElement>(null)
  const mainAction = useRef<HTMLButtonElement>(null)
  const cameFromSearch = useRef(false)
  /** Finds what gets the keyboard focus once the next update is on the page. */
  const focusNext = useRef<(() => HTMLElement | null) | null>(null)
  useEffect(() => {
    const find = focusNext.current
    focusNext.current = null
    find?.()?.focus({ preventScroll: true })
  })
  useEffect(() => {
    if (hasSidePanel()) return
    if (focus?.kind === 'champion') {
      const light = document.querySelector('.light__button[aria-pressed="true"]')
      light?.scrollIntoView({ block: 'nearest' })
    } else if (focus?.kind === 'pool') {
      // On a phone the editor opens at the top: what it lights goes right under it.
      document.querySelector(`[data-lane="${focus.side}-${focus.role}"]`)?.scrollIntoView({ block: 'end' })
    }
  }, [focus])

  const plan = history.present
  const { series, teams } = plan
  const wave = waveOn(lastWave, plan)
  const game = Math.min(selectedGame, series.games.length - 1)
  const draft = series.games[game]!
  const { teams: roster } = session
  const lineups = useMemo(() => lineupsOf(roster, { teams }), [roster, teams])
  const contested = useMemo(() => contestedOf(lineups), [lineups])
  const conflicts = useMemo(() => conflictsOf(series), [series])
  const names = useMemo(
    () => new Map(planner.champions.map((champion) => [champion.id, champion.name])),
    [planner],
  )
  const championName = (id: string) => names.get(id) ?? 'Unknown champion'

  /** Every runway of every game: views[game][side][lane]. */
  const views = useMemo(() => allRunways(series, lineups), [series, lineups])
  const states = useMemo(
    () => draftStates(series.games[game]!, game, playedBefore(series, game)),
    [series, game],
  )
  const stateOf = (championId: string): LightState => {
    const state = states.get(championId) ?? { kind: 'available' }
    return state.kind === 'used' && state.game === game ? { kind: 'picked' } : state
  }
  const viewOf = (side: Side, role: Role) =>
    views[game]![side].find((view) => view.starter.role === role)!

  const chosen = chosenTurn === null ? null : TURNS[chosenTurn]!
  const chosenSide = chosenTurn === null ? null : turnSide(chosenTurn, draft.firstPick)
  const banTurn = chosen?.kind === 'ban' ? chosenSide : null

  useEffect(() => {
    if (!lastWave) return
    const timer = setTimeout(() => setWave(null), WAVE_LENGTH)
    return () => clearTimeout(timer)
  }, [lastWave])

  const hover = (next: Focus | null) => {
    if (restsAt.current === pointerPlace()) return
    restsAt.current = null
    clearTimeout(hoverTimer.current)
    hoverTimer.current = setTimeout(() => setHovered(next), HOVER_DELAY)
  }

  /** Any change of the plan. What was selected no longer applies. */
  const change = (
    action: PlanAction,
    next: Focus | null = null,
    origin: Wave['origin'] = null,
  ) => {
    clearTimeout(hoverTimer.current)
    setHovered(null)
    setWave({ id: (lastWave?.id ?? 0) + 1, before: views, teams, origin })
    setChosenTurn(null)
    setMessage(null)
    setFocus(next)
    dispatch(action)
  }

  /** Going back and forth while a pool is open keeps it open. */
  const step = (type: 'undo' | 'redo') => change({ type }, focus?.kind === 'pool' ? focus : null)

  /** A change that throws picks or bans away says how many, and how to get them back. */
  const discard = (action: PlanAction, what: string, games = series.games) => {
    change(action)
    setMessage(removedCopy(what, countPlaced(games)))
  }

  const goTo = (index: number) => {
    if (index >= series.games.length) return
    setWave(null)
    setHovered(null)
    setSelectedGame(index)
    setChosenTurn(null)
    setMessage(null)
    setFocus((current) => (current?.kind === 'champion' ? null : current))
  }

  const playAction = (side: Side, role: Role, championId: string): Action => ({
    kind: 'pick',
    side,
    role,
    championId,
    slot: chosen?.kind === 'pick' && chosenSide === side ? chosenTurn! : undefined,
  })
  const banAction = (side: Side, championId: string): Action => ({
    kind: 'ban',
    side,
    role: null,
    championId,
    slot: banTurn === side ? chosenTurn! : undefined,
  })

  const act = (action: Action) => {
    const result = apply(series, game, action)
    const { side, role, championId, kind } = action
    if (!result.ok) {
      const player = role ? (viewOf(side, role).starter.player ?? ROLE_NAMES[role]) : ''
      setMessage(refusalCopy(result.reason, player))
      return
    }
    const picker: Focus | null = role && hasSidePanel() ? { kind: 'runway', side, role } : null
    const from = role ?? likelyRole(side, championId)
    change({ type: 'series', series: result.series }, picker, { side, role: from })
    const name = championName(championId)
    const last = game === series.games.length - 1
    if (kind === 'ban') setMessage(`${name} is out for Game ${game + 1}.`)
    else setMessage(last ? `${name} is picked.` : `${name} is gone for both teams from Game ${game + 2}.`)
  }

  const remove = (slot: number) => {
    const { championId, role } = draft.slots[slot]!
    const side = turnSide(slot, draft.firstPick)
    const origin = { side, role: role ?? likelyRole(side, championId) }
    change({ type: 'series', series: clearSlot(series, game, slot) }, null, origin)
    setMessage(`${championName(championId)} is back.`)
  }

  /** Who would play a champion that was not chosen on a runway: a free role that knows it. */
  const likelyRole = (side: Side, championId: string): Role => {
    const free = ROLES.filter((role) => pickSlot(draft, side, role) === null)
    const knows = (role: Role) =>
      viewOf(side, role).lights.some((light) => light.championId === championId)
    return free.find(knows) ?? ROLES.find(knows) ?? free[0] ?? 'top'
  }

  /** First activation selects. The second one does what the panel offers. */
  const activate = (next: Focus) => {
    const again = sameFocus(focus, next)
    if (!again) {
      cameFromSearch.current = false
      setMessage(null)
      setFocus(next)
    } else if (next.kind === 'champion' && stateOf(next.championId).kind === 'available') {
      act(
        banTurn
          ? banAction(banTurn, next.championId)
          : playAction(next.side, next.role, next.championId),
      )
    } else {
      setFocus(null)
    }
  }

  const choose = (championId: string) => {
    const turn = chosenTurn ?? nextTurn(draft)
    const side = turn === null ? 'us' : turnSide(turn, draft.firstPick)
    cameFromSearch.current = true
    focusNext.current = () => mainAction.current
    setMessage(null)
    setFocus({ kind: 'champion', championId, side, role: likelyRole(side, championId) })
  }

  /** The button that had the focus is gone after an action of the panel. */
  const settle = (side: Side, role: Role) => {
    focusNext.current = () =>
      cameFromSearch.current
        ? search.current
        : document.querySelector<HTMLElement>(`[data-lane="${side}-${role}"] button`)
  }

  const onTurn = (slot: number) => {
    const placement = draft.slots[slot]
    if (placement) {
      const side = turnSide(slot, draft.firstPick)
      const role = placement.role ?? likelyRole(side, placement.championId)
      setChosenTurn(null)
      setFocus({ kind: 'champion', championId: placement.championId, side, role })
    } else if (slot === chosenTurn) {
      setChosenTurn(null)
    } else {
      setChosenTurn(slot)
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

  useShortcuts({
    game: goTo,
    search: () => search.current?.focus(),
    undo: () => history.past.length > 0 && step('undo'),
    redo: () => history.future.length > 0 && step('redo'),
    escape: () => {
      setFocus(null)
      setChosenTurn(null)
    },
  })

  // Looking is enough to see the cost. Only where the panel fits next to the runways.
  // Not while a pool is being written: the box would go away with what was typed.
  const writing = focus?.kind === 'pool' ? focus : null
  const looking = hovered && !drag && !writing && hasSidePanel() ? hovered : focus
  const champion = looking?.kind === 'champion' ? looking : null
  const mainActionOf = ({ championId, side, role }: NonNullable<typeof champion>) =>
    banTurn ? banAction(banTurn, championId) : playAction(side, role, championId)
  const attempt = champion ? apply(series, game, mainActionOf(champion)) : null
  const previews =
    attempt?.ok && !wave && champion && stateOf(champion.championId).kind === 'available'
      ? allRunways(attempt.series, lineups)
      : null
  const chance = (options: number) => chanceAt(planner.curve, options)

  /** A list that is being written is not a short pool yet: its alert waits until it closes. */
  const isQuiet = ({ side, starter, record }: Runway) =>
    side === writing?.side && starter.role === writing.role && record !== 'known'
  const calm = (view: Runway): Runway =>
    isQuiet(view) && view.level !== 'unknown' ? { ...view, level: 'clear' } : view
  const title = headlineCopy(headline(series, lineups, isQuiet), lineups, planner, chance)
  const conflict = conflicts[0]
  const example = exampleState(plan)
  const exampleNotice = example === 'none' ? null : exampleCopy(example)

  /** The wave leaves the runway that acted and reaches the others lane by lane. */
  const delayOf = (side: Side, index: number) => {
    const origin = wave?.origin
    if (!origin) return STEP * index
    const distance = Math.abs(index - ROLES.indexOf(origin.role))
    return STEP * (distance + (side === origin.side ? 0 : 1))
  }

  const block = (side: Side) => (
    <div className={`block block--${side}`}>
      <h2 className="block__team">{lineups[side].name}</h2>
      <div className="block__lanes">
        {views[game]![side].map((runway, index) => (
          <Lane
            key={runway.starter.role}
            runway={calm(runway)}
            games={views.map((view) => calm(view[side][index]!))}
            game={game}
            index={index}
            contested={contested}
            planner={planner}
            championName={championName}
            selected={focus}
            onActivate={activate}
            onDragStart={start}
            onHover={hover}
            onFill={() => setFocus({ kind: 'pool', side, role: runway.starter.role })}
            preview={
              previews && {
                runway: previews[game]![side][index]!,
                games: previews.map((view) => view[side][index]!),
              }
            }
            wave={
              wave && {
                id: wave.id,
                runway: wave.before[game]![side][index]!,
                games: wave.before.map((view) => view[side][index]!),
                delay: delayOf(side, index),
              }
            }
          />
        ))}
      </div>
    </div>
  )

  return (
    <div className="screen">
      <TopBar
        screen="runway"
        teams={roster}
        selected={plan.teams}
        onTeam={(side, index) => discard({ type: 'team', side, index }, 'New matchup')}
        tools={
          <>
            <button
              type="button"
              className="button"
              title="Ctrl+Z"
              disabled={history.past.length === 0}
              onClick={() => step('undo')}
            >
              Undo
            </button>
            <button
              type="button"
              className="button"
              title="Ctrl+Y"
              disabled={history.future.length === 0}
              onClick={() => step('redo')}
            >
              Redo
            </button>
            <button
              type="button"
              className="button"
              title="Picks and bans only. Your pools and lineups stay."
              disabled={series.games.every((other) => other.slots.every((slot) => !slot))}
              onClick={() => discard({ type: 'reset-series' }, 'The series is empty')}
            >
              Reset series
            </button>
            <button
              type="button"
              className="button"
              onClick={() =>
                discard(
                  { type: 'example' },
                  'The example took the place of your series',
                  example === 'original' ? [] : series.games,
                )
              }
            >
              Load example series
            </button>
          </>
        }
      >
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
      </TopBar>

      <div className="notices">
        {invented && (
          <p className="notice">
            <strong>Invented data.</strong>{' '}
            {exampleNotice || conflict
              ? 'Not real.'
              : 'These teams, players and numbers are made up. To see real ones, build them from your own copy of the match data, as the README explains.'}
          </p>
        )}
        <SavedNotice {...{ session, planner }} />
        {exampleNotice && (
          <p className="notice notice--example" role="status">
            <strong>{exampleNotice.title}</strong> {exampleNotice.detail}
          </p>
        )}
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

      <div className="headline">
        <h1>{title.title}</h1>
        <p>{title.detail}</p>
      </div>

      <main className="stage">
        {block('them')}
        <div className="games">
          <nav className="games__list" aria-label="Games of the series">
            {series.games.map((_, index) => {
              const broken = conflicts.some((other) => other.game === index)
              return (
                <button
                  key={index}
                  type="button"
                  className={`games__game ${broken ? 'games__game--conflict' : ''}`}
                  aria-current={index === game ? 'step' : undefined}
                  title={`Press ${index + 1}`}
                  onClick={() => goTo(index)}
                >
                  Game {index + 1}
                  {broken && <span aria-label=", a pick or ban no longer holds">!</span>}
                </button>
              )
            })}
          </nav>
          {/* The draft says it too, but on small screens the draft is far below. */}
          <p className="games__message" aria-hidden="true">
            {message}
          </p>
        </div>
        {block('us')}
      </main>

      <aside className={`panel ${focus ? 'panel--open' : ''} ${writing ? 'panel--pool' : ''}`}>
        {champion ? (
          <ChampionPanel
            focus={champion}
            name={championName(champion.championId)}
            game={game}
            lastGame={series.games.length - 1}
            action={mainActionOf(champion)}
            costs={costOf(series, lineups, game, mainActionOf(champion))}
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
            lineups={lineups}
            views={views[game]!}
            championName={championName}
            play={apply(
              series,
              game,
              playAction(champion.side, champion.role, champion.championId),
            )}
            ban={{
              us: apply(series, game, banAction('us', champion.championId)),
              them: apply(series, game, banAction('them', champion.championId)),
            }}
            banTurn={banTurn}
            onTarget={(side, role) => setFocus({ ...champion, side, role })}
            onPlay={() => {
              act(playAction(champion.side, champion.role, champion.championId))
              settle(champion.side, champion.role)
            }}
            onBan={(side) => {
              act(banAction(side, champion.championId))
              settle(champion.side, champion.role)
            }}
            onRemove={() => {
              remove(draft.slots.findIndex((slot) => slot?.championId === champion.championId))
              settle(champion.side, champion.role)
            }}
            onEdit={(side, role, edit) => {
              const crew = pool.edited(side, role, champion.championId, edit)
              change({ type: 'crew', crew }, champion, { side, role })
            }}
            onClose={() => setFocus(null)}
            mainAction={mainAction}
          />
        ) : writing ? (
          <PoolEditor
            key={`${writing.side}-${writing.role}`}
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
            onClose={() => setFocus(null)}
          />
        ) : focus ? (
          <RunwayPanel
            runway={viewOf(focus.side, focus.role)}
            game={game}
            chance={chance}
            planner={planner}
            championName={championName}
            onPool={() => setFocus({ ...focus, kind: 'pool' })}
            onClose={() => setFocus(null)}
          />
        ) : (
          <Legend />
        )}
      </aside>

      <DraftBoard
        game={game}
        draft={draft}
        lineups={lineups}
        conflicts={conflicts}
        championName={championName}
        chosen={chosenTurn}
        dragging={drag !== null}
        over={drag?.over ?? null}
        onFirstPick={(side) =>
          change({ type: 'series', series: setFirstPick(series, game, side) }, focus)
        }
        onTurn={onTurn}
        onRemove={remove}
        onReset={() =>
          discard(
            { type: 'series', series: resetGame(series, game) },
            `Game ${game + 1} is empty`,
            [draft],
          )
        }
        message={message}
        search={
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
        }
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
