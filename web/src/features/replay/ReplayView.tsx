import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Planner } from '../../data/planner.ts'
import type { Replay, Replays } from '../../data/replay.ts'
import { chanceAt } from '../../engine/curve.ts'
import { contested as contestedOf } from '../../engine/decision.ts'
import { turnSide } from '../../engine/draft.ts'
import { headline } from '../../engine/headline.ts'
import { gamesOf, nightOf, saidOf } from '../../engine/night.ts'
import { branchAt, lineupsOfReplay, recapOf, seriesAt, START, turnToTry, type Moment } from '../../engine/replay.ts'
import { draftStates } from '../../engine/runway.ts'
import { createSeries, playedBefore } from '../../engine/series.ts'
import { ROLES, type Side } from '../../engine/types.ts'
import { Credits } from '../../ui/Credits.tsx'
import { date } from '../../ui/format.ts'
import { TopBar } from '../../ui/TopBar.tsx'
import { useFromTop } from '../../ui/useFromTop.ts'
import { headlineCopy } from '../runway/copy.ts'
import { DraftBoard } from '../runway/DraftBoard.tsx'
import { panelSide, sameFocus, type Focus } from '../runway/focus.ts'
import { isLeaving, laneButton } from '../runway/keyboard.ts'
import { startPlan } from '../runway/plan.ts'
import { RunwayPanel } from '../runway/RunwayPanel.tsx'
import { Stage } from '../runway/Stage.tsx'
import { allRunways } from '../runway/wave.ts'
import { comfortBySlot, eventOf, momentCopy, plannerOf, plannerOfNight, recapCopy, titleOf } from './copy.ts'
import { EveChampion, EveNotes, EvePlayer, NightNotes, NightRecap, NightTally } from './NightBefore.tsx'
import { duringCopy, endCopy, eveCopy } from './night-copy.ts'
import { seriesOfPlan } from './matchup.ts'
import type { Place, Practice } from './place.ts'
import { PracticeScreen } from './PracticeScreen.tsx'
import { Recap } from './Recap.tsx'
import { PlayedChampion, RecapNotes, Tally } from './ReplayPanel.tsx'
import { Transport } from './Transport.tsx'
import { usePlayback } from './usePlayback.ts'
import { usePlaybackKeys } from './usePlaybackKeys.ts'
import { laneKey, wavesAfter, type Waves } from './waves.ts'
import '../runway/RunwayScreen.css'
import './Replay.css'
import './NightBefore.css'

export interface ReplayProps {
  dataset: Dataset
  replays: Replays
  place: Place
  setPlace: (place: Place) => void
  /** Position of the two teams of the plan in the lineups. */
  plan: Record<Side, number>
}

const STILL: Waves = new Map()
const NOBODY: ReadonlySet<string> = new Set()

/** A real series, turn by turn, on the same runways. It knows only what was known that day. */
export function ReplayView(props: ReplayProps) {
  const { dataset, replays, place, setPlace } = props
  const { practice } = place
  const replay = replays.series[place.series]!
  const planner = useMemo(() => plannerOf(dataset.planner, replay), [dataset, replay])
  /** The games behind a light, only the ones of before that day. */
  const loadGames: Dataset['loadGames'] = useCallback(
    async (player, champion) =>
      (await dataset.loadReplayGames())[place.series]?.[player]?.[champion] ?? [],
    [dataset, place.series],
  )
  const keep = useCallback((next: Practice) => setPlace({ ...place, practice: next }), [place, setPlace])

  if (practice) {
    return (
      <PracticeScreen
        {...{ dataset, planner, replay, practice, loadGames }}
        onChange={keep}
        onLeave={() => {
          setPlace({ ...place, practice: null })
          window.scrollTo(0, 0)
          requestAnimationFrame(() => document.querySelector<HTMLElement>('.try')?.focus({ preventScroll: true }))
        }}
      />
    )
  }
  return <Playing {...props} {...{ replay, planner, loadGames }} />
}

interface PlayingProps extends ReplayProps {
  replay: Replay
  planner: Planner
  loadGames: Dataset['loadGames']
}

function Playing({ dataset, replays, place, setPlace, plan, replay, planner, loadGames }: PlayingProps) {
  const { moment } = place
  const lineups = useMemo(() => lineupsOfReplay(replay), [replay])
  const contested = useMemo(() => contestedOf(lineups), [lineups])
  const names = useMemo(
    () => new Map(planner.champions.map((champion) => [champion.id, champion.name])),
    [planner],
  )
  const championName = (id: string) => names.get(id) ?? 'Unknown champion'

  const viewsAt = useCallback((at: Moment) => allRunways(seriesAt(replay, at), lineups), [replay, lineups])

  const [focus, setFocus] = useState<Focus | null>(null)
  const [waves, setWaves] = useState<Waves>(STILL)
  const lastWave = useRef(0)
  const onMove = useCallback(
    (from: Moment, to: Moment) => {
      const id = ++lastWave.current
      setWaves((waves) =>
        from.game === to.game ? wavesAfter(waves, id, to.game, viewsAt(from), viewsAt(to)) : STILL,
      )
    },
    [viewsAt],
  )
  const playback = usePlayback(replay, place, setPlace, onMove)

  /** Before the series starts, with the night before open: nothing has been played on the screen. */
  const isEve = place.night && playback.atStart && !playback.playing
  const lastGame = gamesOf(replay) - 1
  const goTo = (game: number) => {
    if (isEve) {
      if (game > lastGame) return
      setFocus(null)
      setPlace({ ...place, eve: game })
      return
    }
    setWaves(STILL)
    playback.game(game)
  }
  const toggleNight = () => {
    setFocus(null)
    setPlace({ ...place, night: !place.night, eve: lastGame })
  }
  const choose = (series: number) => {
    playback.stop()
    setWaves(STILL)
    setFocus(null)
    setPlace({
      ...place,
      series,
      moment: START,
      recap: false,
      practice: null,
      eve: gamesOf(replays.series[series]!) - 1,
    })
  }
  /** Looking at a light or a pick stops the series: it would move under the reader. */
  const look = (next: Focus) => {
    playback.stop()
    setFocus(sameFocus(focus, next) ? null : next)
  }
  /** Opens the simulator just before a pick of this game: the one being looked at, or the last one. */
  const tryAgain = () => {
    const { game, turns } = moment
    const looked = replay.games[game]!.turns.findIndex(
      ([id, role], slot) => role !== null && slot < turns && focus?.kind === 'champion' && focus.championId === id,
    )
    const slot = looked >= 0 ? looked : turnToTry(moment)
    const plan = { ...startPlan().present, series: branchAt(replay, game, slot) }
    playback.stop()
    setPlace({ ...place, practice: { game, slot, work: { plan, game } } })
  }
  /** The keyboard goes to the player that the panel was about, or to what plays where there are no runways. */
  const panel = useRef<HTMLElement>(null)
  const closed = useRef<Focus | null>(null)
  useFromTop(panel, focus ? `${focus.side} ${focus.role} ${focus.kind === 'champion' ? focus.championId : ''}` : '')
  const closePanel = () => {
    closed.current = focus
    setFocus(null)
  }
  useEffect(() => {
    const { current: last } = closed
    closed.current = null
    if (!last?.role) return
    const next = laneButton(last.side, last.role) ?? document.querySelector<HTMLElement>('.transport button:not(:disabled)')
    next?.focus({ preventScroll: true })
  })
  usePlaybackKeys({
    ...playback,
    game: goTo,
    escape: () => (isLeaving(panel.current) ? closePanel() : setFocus(null)),
  })

  // On a phone the runways are under the fold: playing brings all ten into view, and the end its table.
  const { playing } = playback
  useEffect(() => {
    if (!window.matchMedia('(width < 760px)').matches) return
    const into = place.recap ? '.headline' : playing ? '.games' : null
    if (into) document.querySelector(into)?.scrollIntoView({ block: 'start' })
  }, [playing, place.recap])

  /** Their series, unless one of them is already on the screen. */
  const ofPlan = seriesOfPlan(replays, plan)
  const isOpen = seriesOfPlan({ ...replays, series: [replay] }, plan) !== null
  const offered = isOpen ? null : ofPlan

  const { game, turns } = moment
  const views = useMemo(() => viewsAt(moment), [viewsAt, moment])
  /** What the rule would have said, only while somebody looks at it. */
  const night = useMemo(() => (place.night ? nightOf(replay) : null), [place.night, replay])
  const eve = useMemo(
    () =>
      isEve
        ? {
            planner: plannerOfNight(dataset.planner, replay),
            views: allRunways(createSeries(replay.format), lineups),
          }
        : null,
    [isEve, dataset, replay, lineups],
  )
  const measured = dataset.planner.lookAhead?.measured ?? null
  const nightAt = (side: Side, lane: number) => night?.find((one) => one.side === side && one.lane === lane)
  const series = useMemo(() => seriesAt(replay, moment), [replay, moment])
  const draft = series.games[game]!
  const states = useMemo(() => draftStates(draft, game, playedBefore(series, game)), [series, draft, game])
  const recap = useMemo(() => recapOf(replay), [replay])
  const chance = (options: number) => chanceAt(planner.curve, options)
  const pickedBy = (side: Side, championId: string) =>
    views[game]![side].find((view) => view.picked === championId)!

  const title = night
    ? eve
      ? eveCopy(replay, night, place.eve)
      : place.recap
        ? endCopy(replay, night, measured)
        : duringCopy(night, game)
    : place.recap
      ? recapCopy(replay, recap)
      : headlineCopy(headline(series, lineups), lineups, planner, chance, { nameBoth: true })
  const message = place.recap ? null : momentCopy(replay, moment, pickedBy, championName)
  const comfort = comfortBySlot(replay, moment, [...views[game]!.us, ...views[game]!.them])

  const onTurn = (slot: number) => {
    const [championId, role] = replay.games[game]!.turns[slot]!
    // A ban belongs to no runway: its card opens all the same.
    const side = turnSide(slot, draft.firstPick)
    look({ kind: 'champion', championId, side, role: role ?? 'mid' })
  }

  return (
    <div className={`screen screen--replay ${place.recap ? 'screen--recap' : ''} ${place.night ? 'screen--night' : ''}`}>
      <div className="screen__top">
        <TopBar screen="replay">
          <div className="chooser" role="group" aria-label="Series to replay">
            {replays.series.map((one, index) => (
              <button
                key={index}
                type="button"
                aria-pressed={index === place.series}
                onClick={() => choose(index)}
              >
                {titleOf(one)}
              </button>
            ))}
          </div>
        </TopBar>

        <div className="notices">
          <p className="notice played">
            <strong>{titleOf(replay)}</strong>
            <span>{eventOf(replay)}</span>
            <span>{date(replay.day)}</span>
            <button type="button" className="button button--small played__night" aria-pressed={place.night} onClick={toggleNight}>
              The night before
            </button>
            {offered !== null && (
              <button type="button" className="button button--small played__offer" onClick={() => choose(offered)}>
                Your teams: {titleOf(replays.series[offered]!)}
              </button>
            )}
            <span className="played__apart">
              {dataset.invented ? 'An invented series.' : 'A real series.'} Your plan is not here: it waits in{' '}
              <a href="#runway">Runway</a>.
            </span>
          </p>
        </div>

        <div className="headline">
          <h1>{title.title}</h1>
          <p>{title.detail}</p>
        </div>

        {place.recap && night ? (
          <NightRecap {...{ replay }} players={night} onGame={goTo} />
        ) : place.recap ? (
          <Recap {...{ replay, recap, championName }} fiveGames={replays.fiveGames} onGame={goTo} />
        ) : (
          <Stage
            {...{ lineups, championName }}
            // Nearly all of them are contested, and here the lamp itself is what has to be read.
            contested={place.night ? NOBODY : contested}
            planner={eve?.planner ?? planner}
            views={eve?.views ?? views}
            game={eve ? place.eve : game}
            aheadOf={
              night
                ? (side, lane) => {
                    const player = nightAt(side, lane)!
                    return eve ? player.ahead : saidOf(player, game)
                  }
                : undefined
            }
            aheadRow
            selected={focus}
            waveOf={(side, index) => waves.get(laneKey(side, index)) ?? null}
            onGame={goTo}
            onActivate={look}
            outsideText="not comfort"
          />
        )}

        <aside ref={panel} className={`panel ${focus ? 'panel--open' : ''} ${panelSide(focus)}`}>
          {eve && focus?.role && focus.kind === 'champion' ? (
            <EveChampion
              championId={focus.championId}
              name={championName(focus.championId)}
              runway={eve.views[0]![focus.side][ROLES.indexOf(focus.role)]!}
              planner={eve.planner}
              games={gamesOf(replay)}
              onClose={closePanel}
            />
          ) : eve && focus?.role ? (
            <EvePlayer
              runway={eve.views[0]![focus.side][ROLES.indexOf(focus.role)]!}
              player={nightAt(focus.side, ROLES.indexOf(focus.role))!}
              planner={eve.planner}
              championName={championName}
              onClose={closePanel}
            />
          ) : eve ? (
            <EveNotes {...{ replay, measured }} />
          ) : focus?.kind === 'champion' ? (
            <PlayedChampion
              championId={focus.championId}
              name={championName(focus.championId)}
              game={game}
              state={states.get(focus.championId)}
              lineups={lineups}
              views={views[game]!}
              day={replay.day}
              loadGames={loadGames}
              onClose={closePanel}
            />
          ) : focus ? (
            <RunwayPanel
              runway={views[game]![focus.side].find((view) => view.starter.role === focus.role)!}
              {...{ game, chance, planner, championName }}
              onClose={closePanel}
            />
          ) : place.recap && night ? (
            <NightNotes {...{ replay, measured }} players={night} />
          ) : night ? (
            <NightTally {...{ replay, game }} players={night} />
          ) : place.recap ? (
            <RecapNotes {...{ replay }} fiveGames={replays.fiveGames} coverage={planner.coverage} />
          ) : (
            <Tally {...{ replay, moment, recap, views }} />
          )}
        </aside>
      </div>

      <DraftBoard
        {...{ game, draft, lineups, championName, comfort, message, onTurn }}
        conflicts={[]}
        latest={turns > 0 && !place.recap ? turns - 1 : null}
      >
        <Transport {...{ playback, moment }} speed={place.speed} games={replay.games.length} />
        <button type="button" className="button try" onClick={tryAgain}>
          Try a different pick
        </button>
      </DraftBoard>

      <Credits />
    </div>
  )
}
