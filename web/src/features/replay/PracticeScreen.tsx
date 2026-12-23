import { useEffect, useMemo, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Planner } from '../../data/planner.ts'
import type { Replay } from '../../data/replay.ts'
import { turnSide } from '../../engine/draft.ts'
import { arriveIfLost } from '../../ui/arrival.ts'
import { RunwayScreen } from '../runway/RunwayScreen.tsx'
import { useSession } from '../runway/useSession.ts'
import { NOTHING } from '../session/store.ts'
import { branchCopy } from './copy.ts'
import type { Practice } from './place.ts'
import './Practice.css'

interface Props {
  dataset: Dataset
  /** Of the day of the series, with its two teams. */
  planner: Planner
  replay: Replay
  practice: Practice
  loadGames: Dataset['loadGames']
  /** Remembers it while other screens are open. */
  onChange: (practice: Practice) => void
  onLeave: () => void
}

/**
 * The real simulator on a copy of a series, with the lineups and pools of that day. It has a session of
 * its own that saves nothing: the plan of the coach is not here, so nothing here can touch it.
 */
export function PracticeScreen({ dataset, planner, replay, practice, loadGames, onChange, onLeave }: Props) {
  const { game, slot } = practice
  const [opened] = useState(() => ({ ...NOTHING, ...practice.work }))
  const day = useMemo((): Dataset => ({ ...dataset, planner, loadGames }), [dataset, planner, loadGames])
  const waits = opened.plan.series.games[game]!.slots[slot] === null
  const side = turnSide(slot, replay.games[game]!.firstPick)
  const role = replay.games[game]!.turns[slot]![1]!
  const [start] = useState(() =>
    waits ? { focus: { kind: 'runway' as const, side, role }, turn: slot } : {},
  )
  const session = useSession(day, opened, { keep: false, ...start })

  const plan = session.history.present
  useEffect(() => {
    if (plan !== practice.work.plan || session.game !== practice.work.game) {
      onChange({ game, slot, work: { plan, game: session.game } })
    }
  }, [plan, session.game, practice, game, slot, onChange])

  // On a phone, the runway that has to choose comes into view.
  useEffect(() => {
    window.scrollTo(0, 0)
    arriveIfLost()
    if (!window.matchMedia('(width < 760px)').matches) return
    document.querySelector(`[data-lane="${side}-${role}"]`)?.scrollIntoView({ block: 'center' })
  }, [side, role])

  const names = useMemo(() => new Map(planner.champions.map(({ id, name }) => [id, name])), [planner])
  return (
    <RunwayScreen
      dataset={day}
      session={session}
      practice={{
        game,
        banner: (
          <p className="notice practice" role="status">
            <strong className="practice__name">Practice copy</strong>
            <strong>Your plan is not touched.</strong>
            <span>{branchCopy(replay, practice, (id) => names.get(id) ?? 'an unknown champion')}</span>
            <button type="button" className="button button--main button--small" onClick={onLeave}>
              Back to the replay
            </button>
          </p>
        ),
      }}
    />
  )
}
