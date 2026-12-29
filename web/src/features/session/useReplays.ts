import { useCallback, useEffect, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { KnownReplays } from '../runway/real-copy.ts'

/** After the frame that has the lights, and not in it. */
const AFTER_THE_LIGHTS = 50

/**
 * The real series, for the example and for the names of whoever made its picks. It is above the screens: the sheet of
 * the staff and Scout name them too, also when somebody opens the app there. No runway waits for it.
 */
export function useReplays(dataset: Dataset): KnownReplays {
  const [replays, setReplays] = useState<KnownReplays>({ kind: 'waiting' })
  const [asked, setAsked] = useState(0)
  const retry = useCallback(() => {
    setReplays({ kind: 'waiting' })
    setAsked((times) => times + 1)
  }, [])
  useEffect(() => {
    let current = true
    const timer = setTimeout(
      () =>
        dataset.loadReplays().then(
          ({ series }) => current && setReplays({ kind: 'ready', series }),
          (error: unknown) => {
            console.warn('The real series did not arrive.', error)
            if (current) setReplays({ kind: 'failed', retry })
          },
        ),
      asked === 0 ? AFTER_THE_LIGHTS : 0,
    )
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [dataset, asked, retry])
  return replays
}
