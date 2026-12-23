import type { Dataset } from '../../data/load.ts'
import { playersById, type Players } from '../../data/players.ts'
import { startPlan } from '../runway/plan.ts'
import { isOriginal, read, type Known, type Problem, type Work } from './saved.ts'

/** The only thing this app keeps in the browser. The invented teams have their own, for developers. */
export const keyOf = ({ invented }: Dataset) => (invented ? 'fearlessrunway-example' : 'fearlessrunway')

/** Only that the welcome was closed, or that one of its ways in was taken. Never what was chosen. */
const seenKeyOf = (dataset: Dataset) => `${keyOf(dataset)}-seen`

/** What the app opens with. */
export interface Opened extends Work {
  /** Something of the coach came back. */
  restored: boolean
  problems: Problem[]
  /** The browser does not even let the app look. */
  blocked: boolean
  /** Asked for from the start only when a saved lineup needs it. */
  players: Players | null
  /** A saved lineup needed the players and they did not load. */
  playersMissing: boolean
  /** Nothing of anybody in this browser, or no way to know: whoever this is may not know what the app is. */
  isNew: boolean
}

export const NOTHING: Opened = {
  plan: startPlan().present,
  game: 0,
  restored: false,
  problems: [],
  blocked: false,
  players: null,
  playersMissing: false,
  isNew: false,
}

/** What the browser keeps now, as it is. Null when there is nothing, or no way to look. */
export function savedText(dataset: Dataset): string | null {
  try {
    return window.localStorage.getItem(keyOf(dataset))
  } catch {
    return null
  }
}

/** Looks for the work of the last visit. Whatever happens here, the app opens. */
export async function openSaved(dataset: Dataset): Promise<Opened> {
  let text: string | null
  let isSeen: boolean
  try {
    text = window.localStorage.getItem(keyOf(dataset))
    isSeen = window.localStorage.getItem(seenKeyOf(dataset)) !== null
  } catch {
    // It cannot remember that the welcome was seen. Better twice than never.
    return { ...NOTHING, blocked: true, isNew: true }
  }
  if (text === null) return { ...NOTHING, isNew: !isSeen }

  const known: Known = { planner: dataset.planner, players: null }
  let work = read(text, known)
  let players: Players | null = null
  const needed = Object.keys(work.plan.crew.seats).length > 0
  if (needed) {
    players = await dataset.loadPlayers().catch((error: unknown) => {
      console.error(error)
      return null
    })
    if (players) work = read(text, { ...known, players: playersById(players) })
  }
  return {
    ...work,
    restored: !isOriginal(work.plan, dataset.planner),
    blocked: false,
    players,
    playersMissing: needed && !players,
    isNew: false,
  }
}

/** Once somebody closes the welcome or goes in. Not when it is shown: who looks away and reloads sees it again. */
export function markSeen(dataset: Dataset) {
  try {
    window.localStorage.setItem(seenKeyOf(dataset), 'yes')
  } catch {
    // It will be there again in the next visit.
  }
}

/** 'blocked': the browser refuses. 'other-tab': another one saved, and this one stopped. */
export type KeeperState = 'on' | 'blocked' | 'other-tab'

export interface Keeper {
  state: () => KeeperState
  subscribe: (listener: () => void) => () => void
  /** Null erases it: there is nothing to keep. */
  keep: (text: string | null) => void
}

/** For what must leave no trace. It does not even look at the storage. */
export const NO_KEEPER: Keeper = { state: () => 'on', subscribe: () => () => {}, keep: () => {} }

/** Writes the work of the coach in the browser, and knows when it cannot. */
export function createKeeper(key: string, blocked: boolean): Keeper {
  let state: KeeperState = blocked ? 'blocked' : 'on'
  const listeners = new Set<() => void>()
  const become = (next: KeeperState) => {
    state = next
    for (const listener of listeners) listener()
  }
  // The browser only tells the other tabs. Saving on would erase what was just written there.
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) become('other-tab')
  }
  return {
    state: () => state,
    subscribe(listener: () => void) {
      if (listeners.size === 0) window.addEventListener('storage', onStorage)
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) window.removeEventListener('storage', onStorage)
      }
    },
    keep(text: string | null) {
      if (state !== 'on') return
      try {
        if (text === null) window.localStorage.removeItem(key)
        else window.localStorage.setItem(key, text)
      } catch {
        become('blocked')
      }
    },
  }
}
