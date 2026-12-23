import { useEffect, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Figures } from './figures.ts'

/** Null until they come. Failed: the welcome says what it has to say without them. */
export type FiguresState = Figures | 'failed' | null

/**
 * The numbers of the series that opens by default. They are asked for after the first lights are on the
 * screen, and with them Replay is ready for the click.
 */
export function useFigures(dataset: Dataset): FiguresState {
  const [figures, setFigures] = useState<FiguresState>(null)
  useEffect(() => {
    let current = true
    // After the frame that has the lights, and not in it.
    const timer = setTimeout(() => {
      Promise.all([dataset.loadReplays(), import('./figures.ts')]).then(
        ([{ series }, { figuresOf }]) => current && setFigures(figuresOf(series[0]!)),
        (error: unknown) => {
          console.warn('The numbers of the welcome did not arrive.', error)
          if (current) setFigures('failed')
        },
      )
    }, 50)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [dataset])
  return figures
}
