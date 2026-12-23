import { useCallback, useEffect, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { KnownBans } from '../scout/ban-warning.ts'

/** Long enough for the runways to be on the screen before anything else is asked for. */
const AFTER_THE_LIGHTS = 400

/**
 * The bans of every team, from the report of Scout. Nothing on the runways waits for them, and when they do
 * not come it is said: no warning has to mean that there is none. Not in a practice copy of a series.
 */
export function useBans(dataset: Dataset, isPractice: boolean): KnownBans {
  const [bans, setBans] = useState<KnownBans>({ kind: 'waiting' })
  const load = useCallback(() => {
    setBans({ kind: 'waiting' })
    dataset.loadScout().then(
      (scout) => setBans({ kind: 'ready', scout }),
      (error: unknown) => {
        console.warn('The bans of the opponent did not arrive.', error)
        setBans({ kind: 'failed', retry: () => setAsked((times) => times + 1) })
      },
    )
  }, [dataset])
  const [asked, setAsked] = useState(0)
  useEffect(() => {
    if (isPractice) return
    const timer = setTimeout(load, asked === 0 ? AFTER_THE_LIGHTS : 0)
    return () => clearTimeout(timer)
  }, [load, isPractice, asked])
  return bans
}
