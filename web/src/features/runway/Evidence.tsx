import { useState } from 'react'
import type { Evidence as EvidenceData } from '../../data/planner.ts'
import { date } from './copy.ts'

interface Props {
  load: () => Promise<EvidenceData>
  playerId: string
  championId: string
}

type State = { kind: 'closed' | 'loading' | 'failed' } | { kind: 'ready'; games: Row[] }
type Row = EvidenceData[string][string][number]

/** The games behind a light, one click away. */
export function Evidence({ load, playerId, championId }: Props) {
  const [state, setState] = useState<State>({ kind: 'closed' })

  const open = () => {
    if (state.kind === 'ready' || state.kind === 'loading') return
    setState({ kind: 'loading' })
    load().then(
      (evidence) =>
        setState({ kind: 'ready', games: evidence[playerId]?.[championId] ?? [] }),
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
