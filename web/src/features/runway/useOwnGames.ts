import { useEffect, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { OwnGames } from '../../data/planner.ts'

export type Own = { kind: 'loading' } | { kind: 'failed' } | ({ kind: 'ready' } & OwnGames)

/** The games of the player, asked for when the panel opens. Nothing on the screen waits for them. */
export function useOwnGames(load: Dataset['loadOwnGames'], playerId: string | null) {
  const [asked, setAsked] = useState(0)
  const [found, setFound] = useState<{ playerId: string | null; own: Own }>({ playerId: null, own: { kind: 'loading' } })
  useEffect(() => {
    if (playerId === null) return
    let current = true
    load(playerId).then(
      (own) => current && setFound({ playerId, own: { kind: 'ready', ...own } }),
      (error: unknown) => {
        console.warn('The games of the player did not arrive.', error)
        if (current) setFound({ playerId, own: { kind: 'failed' } })
      },
    )
    return () => {
      current = false
    }
  }, [load, playerId, asked])
  const own: Own = found.playerId === playerId ? found.own : { kind: 'loading' }
  return { own, retry: () => setAsked(asked + 1) }
}
