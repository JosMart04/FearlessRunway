import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Replays } from '../../data/replay.ts'
import { chanceAt } from '../../engine/curve.ts'
import { contested as contestedOf } from '../../engine/decision.ts'
import { turnSide } from '../../engine/draft.ts'
import { headline } from '../../engine/headline.ts'
import { lineupsOfReplay, recapOf, seriesAt, START, type Moment } from '../../engine/replay.ts'
import { draftStates } from '../../engine/runway.ts'
import { playedBefore } from '../../engine/series.ts'
import type { Side } from '../../engine/types.ts'
import { Credits } from '../../ui/Credits.tsx'
import { date } from '../../ui/format.ts'
import { TopBar } from '../../ui/TopBar.tsx'
import { headlineCopy } from '../runway/copy.ts'
import { DraftBoard } from '../runway/DraftBoard.tsx'
import { sameFocus, type Focus } from '../runway/focus.ts'
import { RunwayPanel } from '../runway/RunwayPanel.tsx'
import { Stage } from '../runway/Stage.tsx'
import { allRunways } from '../runway/wave.ts'
import { comfortBySlot, eventOf, momentCopy, plannerOf, recapCopy, titleOf } from './copy.ts'
import type { Place } from './place.ts'
import { Recap } from './Recap.tsx'
import { PlayedChampion, RecapNotes, Tally } from './ReplayPanel.tsx'
import { Transport } from './Transport.tsx'
import { usePlayback } from './usePlayback.ts'
import { usePlaybackKeys } from './usePlaybackKeys.ts'
import { laneKey, wavesAfter, type Waves } from './waves.ts'
import '../runway/RunwayScreen.css'
import './Replay.css'

export interface ReplayProps {
  dataset: Dataset
  replays: Replays
  place: Place
  setPlace: (place: Place) => void
}

const STILL: Waves = new Map()

/** A real series, turn by turn, on the same runways. It knows only what was known that day. */
export function ReplayView({ dataset, replays, place, setPlace }: ReplayProps) {
  const { moment } = place
  const replay = replays.series[place.series]!
  const planner = useMemo(() => plannerOf(dataset.planner, replay), [dataset, replay])
  const lineups = useMemo(() => lineupsOfReplay(replay), [replay])
  const contested = useMemo(() => contestedOf(lineups), [lineups])
  const names = useMemo(
    () => new Map(planner.champions.map((champion) => [champion.id, champion.name])),
    [planner],
  )
  const championName = (id: string) => names.get(id) ?? 'Unknown champion'

  const viewsAt = useCallback((at: Moment) => allRunways(seriesAt(replay, at), lineups), [replay, lineups])

  /** The games behind a light, only the ones of before that day. */
  const loadGames: Dataset['loadGames'] = useCallback(
    async (player, champion) =>
      (await dataset.loadReplayGames())[place.series]?.[player]?.[champion] ?? [],
    [dataset, place.series],
  )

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

  const goTo = (game: number) => {
    setWaves(STILL)
    playback.game(game)
  }
  const choose = (series: number) => {
    playback.stop()
    setWaves(STILL)
    setFocus(null)
    setPlace({ ...place, series, moment: START, recap: false })
  }
  /** Looking at a light or a pick stops the series: it would move under the reader. */
  const look = (next: Focus) => {
    playback.stop()
    setFocus(sameFocus(focus, next) ? null : next)
  }
  usePlaybackKeys({ ...playback, game: goTo, escape: () => setFocus(null) })

  // On a phone the runways are under the fold: playing brings all ten into view, and the end its table.
  const { playing } = playback
  useEffect(() => {
    if (!window.matchMedia('(width < 760px)').matches) return
    const into = place.recap ? '.headline' : playing ? '.games' : null
    if (into) document.querySelector(into)?.scrollIntoView({ block: 'start' })
  }, [playing, place.recap])

  const { game, turns } = moment
  const views = useMemo(() => viewsAt(moment), [viewsAt, moment])
  const series = useMemo(() => seriesAt(replay, moment), [replay, moment])
  const draft = series.games[game]!
  const states = useMemo(() => draftStates(draft, game, playedBefore(series, game)), [series, draft, game])
  const recap = useMemo(() => recapOf(replay), [replay])
  const chance = (options: number) => chanceAt(planner.curve, options)
  const pickedBy = (side: Side, championId: string) =>
    views[game]![side].find((view) => view.picked === championId)!

  const title = place.recap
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
    <div className={`screen screen--replay ${place.recap ? 'screen--recap' : ''}`}>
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

      {place.recap ? (
        <Recap {...{ replay, recap, championName }} fiveGames={replays.fiveGames} onGame={goTo} />
      ) : (
        <Stage
          {...{ lineups, planner, views, game, contested, championName }}
          selected={focus}
          waveOf={(side, index) => waves.get(laneKey(side, index)) ?? null}
          onGame={goTo}
          onActivate={look}
          outsideText="not comfort"
        />
      )}

      <aside className={`panel ${focus ? 'panel--open' : ''}`}>
        {focus?.kind === 'champion' ? (
          <PlayedChampion
            championId={focus.championId}
            name={championName(focus.championId)}
            game={game}
            state={states.get(focus.championId)}
            lineups={lineups}
            views={views[game]!}
            day={replay.day}
            loadGames={loadGames}
            onClose={() => setFocus(null)}
          />
        ) : focus ? (
          <RunwayPanel
            runway={views[game]![focus.side].find((view) => view.starter.role === focus.role)!}
            {...{ game, chance, planner, championName }}
            onClose={() => setFocus(null)}
          />
        ) : place.recap ? (
          <RecapNotes {...{ replay }} fiveGames={replays.fiveGames} />
        ) : (
          <Tally {...{ replay, moment, recap, views }} />
        )}
      </aside>

      <DraftBoard
        {...{ game, draft, lineups, championName, comfort, message, onTurn }}
        conflicts={[]}
        latest={turns > 0 && !place.recap ? turns - 1 : null}
      >
        <Transport {...{ playback, moment }} speed={place.speed} games={replay.games.length} />
      </DraftBoard>

      <Credits />
    </div>
  )
}
