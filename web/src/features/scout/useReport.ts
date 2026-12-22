import { useCallback, useRef, useState, type ComponentType } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Scout } from '../../data/scout.ts'
import type { ReportProps } from './Report.tsx'

export type ReportState =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; scout: Scout; Report: ComponentType<ReportProps> }

/** The report and its screen, asked for the first time Scout opens and kept from then on. */
export function useReport(dataset: Dataset): { state: ReportState; load: () => void } {
  const [state, setState] = useState<ReportState>({ kind: 'loading' })
  const asked = useRef(false)

  const load = useCallback(() => {
    if (asked.current) return
    asked.current = true
    setState({ kind: 'loading' })
    Promise.all([dataset.loadScout(), import('./Report.tsx')]).then(
      ([scout, { Report }]) => setState({ kind: 'ready', scout, Report }),
      (error: unknown) => {
        console.error(error)
        asked.current = false
        setState({ kind: 'failed' })
      },
    )
  }, [dataset])

  return { state, load }
}
