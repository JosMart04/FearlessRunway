import { LAST_TURN, SPEEDS, type Moment } from '../../engine/replay.ts'
import type { Playback } from './usePlayback.ts'

const ICONS = {
  play: 'M5 3v14l12-7Z',
  pause: 'M5 3h3.5v14H5zM11.5 3H15v14h-3.5z',
  back: 'M13.5 4v12L5.5 10Z',
  forward: 'M6.5 4v12l8-6Z',
  start: 'M4 4h2.4v12H4zM16 4v12l-8.5-6Z',
  end: 'M13.6 4H16v12h-2.4zM4 4v12l8.5-6Z',
}

const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg viewBox="0 0 20 20" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
)

interface Props {
  playback: Playback
  moment: Moment
  speed: number
  games: number
}

/** Play, step, jump and speed. Every button has its key in the title. */
export function Transport({ playback, moment: { game, turns }, speed, games }: Props) {
  const { playing, atStart, atEnd } = playback
  const main = playing ? 'Pause' : atEnd ? 'Watch again' : 'Play'
  // Back to the start of this game first, and from there to the one before.
  const earlier = turns > 0 || atEnd ? game : game - 1
  return (
    <div className="transport" role="group" aria-label="Playback">
      <button
        type="button"
        className="transport__step"
        aria-label={earlier === game ? `Start of Game ${game + 1}` : `Game ${game}`}
        title="Press 1 to 5 to go to a game"
        disabled={earlier < 0}
        onClick={() => playback.game(earlier)}
      >
        <Icon name="start" />
      </button>
      <button
        type="button"
        className="transport__step"
        aria-label="One turn back"
        title="Left arrow"
        disabled={atStart}
        onClick={playback.back}
      >
        <Icon name="back" />
      </button>
      <button type="button" className="button button--main transport__play" title="Space" onClick={playback.toggle}>
        <Icon name={playing ? 'pause' : 'play'} />
        {main}
      </button>
      <button
        type="button"
        className="transport__step"
        aria-label="One turn forward"
        title="Right arrow"
        disabled={atEnd}
        onClick={playback.forward}
      >
        <Icon name="forward" />
      </button>
      <button
        type="button"
        className="transport__step"
        aria-label={game + 1 < games ? `Game ${game + 2}` : 'The whole series in one table'}
        title={game + 1 < games ? 'Press 1 to 5 to go to a game' : 'The whole series in one table'}
        disabled={atEnd}
        onClick={() => (game + 1 < games ? playback.game(game + 1) : playback.toRecap())}
      >
        <Icon name="end" />
      </button>
      <div className="transport__speed" role="group" aria-label="Speed">
        {SPEEDS.map((one) => (
          <button key={one} type="button" aria-pressed={one === speed} onClick={() => playback.speed(one)}>
            {one}×
          </button>
        ))}
      </div>
      <p className="transport__place">{atEnd ? 'The end' : turns === 0 ? 'Before the draft' : `Turn ${turns} of ${LAST_TURN}`}</p>
    </div>
  )
}
