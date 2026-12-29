import { useLayoutEffect, useRef } from 'react'
import type { Dataset } from '../../data/load.ts'
import { date } from '../../ui/format.ts'
import { useMatch } from '../../ui/useMatch.ts'
import { LightField } from './LightField.tsx'
import { useFigures } from './useFigures.ts'
import './Welcome.css'

interface Props {
  dataset: Dataset
  /** The two teams of the plan that waits under it. */
  matchup: [us: string, them: string]
  /** Nothing is planned in it. */
  isBlank: boolean
  /** Puts our team in the series of the picture, against what the opponent really did. Not for every matchup. */
  onExample?: () => void
  onSeries: () => void
  onPlan: () => void
  onClose: () => void
}

/**
 * What the app does, for whoever has never heard of it, and two ways in. The picture is a real series: every
 * light is counted from its file.
 */
export function Welcome({ dataset, matchup: [us, them], isBlank, onExample, onSeries, onPlan, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  // Before the first paint: Runway is never seen without it for a moment.
  useLayoutEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal()
    // The title, and not the button to close: that is what a screen reader has to say first.
    title.current!.focus({ preventScroll: true })
  }, [])
  const figures = useFigures(dataset)
  const isWide = useMatch('(width >= 1600px)')

  return (
    <dialog ref={dialog} className="welcome" aria-labelledby="welcome-title" onClose={onClose}>
      <div className="welcome__words">
        <p className="welcome__brand">FearlessRunway</p>
        <h1 ref={title} id="welcome-title" tabIndex={-1}>
          See how many games your champion pool has left.
        </h1>
        <p>
          In League of Legends, each player picks a champion every game. In a Fearless Draft series, a champion played
          once is gone for both teams.
        </p>
        <p>This is where the coaching staff plans the whole series.</p>
        <div className="welcome__actions">
          {onExample && (
            <button type="button" className="button button--main" onClick={onExample}>
              Put {us} in this series
            </button>
          )}
          <button type="button" className={`button ${onExample ? '' : 'button--main'}`} onClick={onSeries}>
            {onExample ? 'Watch it turn by turn' : figures === 'failed' ? 'Watch a series' : 'Watch this series'}
          </button>
          <button type="button" className={onExample ? 'link welcome__plan' : 'button'} onClick={onPlan}>
            {onExample && isBlank ? 'Start with an empty plan' : `Plan ${us} against ${them}`}
          </button>
        </div>
      </div>
      <div className="welcome__series">
        {figures && figures !== 'failed' && (
          <>
            <p className="welcome__about">
              <strong>
                {figures.teams.join(' against ')}, {date(figures.day)}
                {dataset.invented && ', an invented series'}.
              </strong>{' '}
              Each light is a champion that one of the ten players uses in pro games.
            </p>
            <LightField games={figures.games} lines={isWide ? 4 : 3} />
            <p className="welcome__legend">
              <i aria-hidden="true" /> Orange line: what this app would have said the night before.
            </p>
          </>
        )}
      </div>
      <button type="button" className="card__close welcome__close" aria-label="Close the welcome" onClick={() => dialog.current!.close()}>
        ×
      </button>
    </dialog>
  )
}
