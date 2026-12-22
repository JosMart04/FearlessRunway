import { useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { PlayedGame } from '../../data/planner.ts'
import { date } from './copy.ts'

interface Props {
  load: Dataset['loadGames']
  playerId: string
  championId: string
}

type State = { kind: 'closed' | 'loading' | 'failed' } | { kind: 'ready'; games: PlayedGame[] }

/** The games behind a light, one click away. */
export function Evidence({ load, playerId, championId }: Props) {
  const [state, setState] = useState<State>({ kind: 'closed' })

  const open = () => {
    if (state.kind === 'ready' || state.kind === 'loading') return
    setState({ kind: 'loading' })
    load(playerId, championId).then(
      (games) => setState({ kind: 'ready', games }),
      () => setState({ kind: 'failed' }),
    )
  }

  return (
    <details className="evidence" onToggle={(event) => event.currentTarget.open && open()}>
      <summary>See the games</summary>
      {state.kind === 'loading' && <p>Loading the games…</p>}
      {state.kind === 'failed' && <p>The games could not be loaded. Close and open to try again.</p>}
      {state.kind === 'ready' && state.games.length === 0 && <p>No games found for this light.</p>}
      {state.kind === 'ready' && (
        <ul>
          {state.games.map(([day, event, game]) => (
            <li key={`${day}${event}${game}`}>
              {date(day)}
              <span>
                {event}, game {game}
              </span>
            </li>
          ))}
        </ul>
      )}
    </details>
  )
}
