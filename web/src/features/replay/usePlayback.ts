import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Replay } from '../../data/replay.ts'
import { endOf, next, pause, previous, START, type Moment } from '../../engine/replay.ts'
import type { Place } from './place.ts'

/** Past this delay the computer was busy or asleep: going on from now is better than running after it. */
const TOO_LATE = 400

/** The controls of a replay. `onMove` hears every step of one turn, to show what changed. */
export function usePlayback(
  replay: Replay,
  place: Place,
  setPlace: (place: Place) => void,
  onMove: (from: Moment, to: Moment) => void,
) {
  const [playing, setPlaying] = useState(false)
  /** When the next step should happen. Counting from it keeps the length of a run exact. */
  const due = useRef(0)
  /** Where it is now, also between two keys that come before the screen draws the first one. */
  const now = useRef(place)
  useLayoutEffect(() => {
    now.current = place
  }, [place])
  const put = useCallback(
    (change: Partial<Place>) => {
      now.current = { ...now.current, ...change }
      setPlace(now.current)
    },
    [setPlace],
  )

  /** One turn on. After the last one comes the whole series in a table. */
  const advance = useCallback(() => {
    const { moment, recap } = now.current
    if (recap) return
    const to = next(replay, moment)
    if (to) {
      onMove(moment, to)
      put({ moment: to })
    } else {
      setPlaying(false)
      put({ recap: true })
    }
  }, [replay, put, onMove])

  const { moment, recap, speed } = place
  useEffect(() => {
    if (!playing) return
    const time = performance.now()
    if (time - due.current > TOO_LATE) due.current = time
    due.current += pause(moment, speed)
    const timer = setTimeout(advance, due.current - time)
    return () => clearTimeout(timer)
  }, [playing, moment, speed, advance])

  useEffect(() => {
    const onHidden = () => document.hidden && setPlaying(false)
    document.addEventListener('visibilitychange', onHidden)
    return () => document.removeEventListener('visibilitychange', onHidden)
  }, [])

  return {
    playing,
    stop: () => setPlaying(false),
    toggle: () => {
      due.current = performance.now()
      if (recap) put({ moment: START, recap: false })
      setPlaying(recap || !playing)
    },
    forward: () => {
      setPlaying(false)
      advance()
    },
    back: () => {
      setPlaying(false)
      const { moment: from, recap: atEnd } = now.current
      if (atEnd) return put({ recap: false })
      const to = previous(from)
      if (!to) return
      onMove(from, to)
      put({ moment: to })
    },
    /** To the start of a game. Playing goes on from there. */
    game: (game: number) => {
      if (game >= replay.games.length) return
      due.current = performance.now()
      put({ recap: false, moment: { game, turns: 0 } })
    },
    toRecap: () => {
      setPlaying(false)
      put({ moment: endOf(replay), recap: true })
    },
    speed: (speed: Place['speed']) => {
      due.current = performance.now()
      put({ speed })
    },
    atStart: !recap && moment.game === 0 && moment.turns === 0,
    atEnd: recap,
  }
}

export type Playback = ReturnType<typeof usePlayback>
