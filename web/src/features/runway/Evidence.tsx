import { useEffect, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { PlayedGame } from '../../data/planner.ts'
import { date } from './copy.ts'

interface Props {
  load: Dataset['loadGames']
  playerId: string
  championId: string
}

type State = { kind: 'loading' | 'failed' } | { kind: 'ready'; games: PlayedGame[] }

/** The games behind a light, one click away. They are only asked for when it opens. */
export function Evidence(props: Props) {
  const [open, setOpen] = useState(false)
  return (
    <details className="evidence" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>See the games</summary>
      {open && <GameList {...props} />}
    </details>
  )
}

/** The games of a player on a champion, newest first. */
export function GameList({ load, playerId, championId }: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' })
  useEffect(() => {
    let current = true
    load(playerId, championId).then(
      (games) => current && setState({ kind: 'ready', games }),
      () => current && setState({ kind: 'failed' }),
    )
    return () => {
      current = false
    }
  }, [load, playerId, championId])

  return (
    <div className="evidence">
      {state.kind === 'loading' && <p>Loading the games…</p>}
      {state.kind === 'failed' && <p>The games could not be loaded. Close and open to try again.</p>}
      {state.kind === 'ready' && state.games.length === 0 && <p>No games found for this champion.</p>}
      {state.kind === 'ready' && <Rows games={state.games} />}
    </div>
  )
}

/** The same when they are already here. */
export const Games = ({ games }: { games: PlayedGame[] }) => (
  <div className="evidence">
    <Rows games={games} />
  </div>
)

const Rows = ({ games }: { games: PlayedGame[] }) => (
  <ul>
    {/* Two series of one day can have the same row, so the place is part of the key. */}
    {games.map(([day, event, game], index) => (
      <li key={`${index}${day}`}>
        {date(day)}
        <span>
          {event}, game {game}
        </span>
      </li>
    ))}
  </ul>
)
