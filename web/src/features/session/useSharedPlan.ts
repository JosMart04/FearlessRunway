import { useEffect, useRef, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import { playersById, type Players } from '../../data/players.ts'
import { LINK_REFUSED } from '../pool/copy.ts'
import type { Session } from '../runway/useSession.ts'
import { check, stepFor, type Incoming } from './incoming.ts'
import { fromLink, isPlanLink } from './link.ts'
import { savedText } from './store.ts'

export type SharedPlan =
  | { kind: 'none' }
  /** First: the app has just opened with it, so there is nothing else to show meanwhile. */
  | { kind: 'reading'; hash: string; isFirst: boolean }
  | { kind: 'asking'; incoming: Incoming; players: Players; saved: string | null }

const inAddress = (isFirst: boolean): SharedPlan => {
  const { hash } = window.location
  return isPlanLink(hash) ? { kind: 'reading', hash, isFirst } : { kind: 'none' }
}

/** Once it is settled, and not before: reloading then never goes over newer changes, and nobody loses the link. */
function cleanAddress() {
  if (!isPlanLink(window.location.hash)) return
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
}

/** The plan of the address, if it has one: when the app opens, and when a link is pasted over it. */
export function useSharedPlan(dataset: Dataset, session: Session, onPasted: () => void) {
  const [shared, setShared] = useState<SharedPlan>(() => inAddress(true))
  // The plan can change while the link is read. What decides is what is there at the end.
  const latest = useRef(session)
  useEffect(() => {
    latest.current = session
  })

  useEffect(() => {
    // The browser does not load the page again when only this part changes.
    const onChange = () => {
      const next = inAddress(false)
      setShared(next)
      if (next.kind !== 'reading') return
      latest.current.setNotOpened(null)
      onPasted()
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [onPasted])

  useEffect(() => {
    if (shared.kind !== 'reading') return
    let current = true
    const { planner } = dataset

    const settle = () => {
      cleanAddress()
      setShared({ kind: 'none' })
    }
    const read = async () => {
      const link = await fromLink(shared.hash, planner)
      if (!current) return
      if ('problem' in link) {
        latest.current.setNotOpened({ reason: LINK_REFUSED[link.problem] })
        return settle()
      }
      const players = await dataset.loadPlayers().catch((error: unknown) => {
        console.error(error)
        return null
      })
      if (!current) return
      if (!players) {
        // Nothing is wrong with the link: it stays in the address, and it can be tried again.
        const retry = () => {
          latest.current.setNotOpened(null)
          setShared({ ...shared, isFirst: false })
        }
        latest.current.setNotOpened({ reason: LINK_REFUSED.players, retry })
        return setShared({ kind: 'none' })
      }
      const incoming = check(link.text, { planner, players: playersById(players) })
      if ('problem' in incoming) {
        latest.current.setNotOpened({ reason: LINK_REFUSED[incoming.problem] })
        return settle()
      }
      const { history, game, saving, open, players: known } = latest.current
      // Its lineups need them.
      if (!known.data) known.load()
      // When the app cannot write, there is nothing there that it could write over.
      const saved = saving.state === 'on' ? savedText(dataset) : null
      const step = stepFor(incoming, { plan: history.present, game }, saved !== null, planner)
      if (step === 'ask') return setShared({ kind: 'asking', incoming, players, saved })
      if (step === 'open') open(incoming.work, 'link')
      settle()
    }

    void read()
    return () => {
      current = false
    }
  }, [dataset, shared])

  const close = () => {
    cleanAddress()
    setShared({ kind: 'none' })
  }
  return { shared, close }
}
