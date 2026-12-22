/** Undo and redo over immutable values. */
export interface History<T> {
  past: readonly T[]
  present: T
  future: readonly T[]
}

const LIMIT = 200

export const startHistory = <T>(present: T): History<T> => ({ past: [], present, future: [] })

export const commit = <T>(history: History<T>, next: T): History<T> =>
  next === history.present
    ? history
    : { past: [...history.past, history.present].slice(-LIMIT), present: next, future: [] }

export function undo<T>(history: History<T>): History<T> {
  if (history.past.length === 0) return history
  return {
    past: history.past.slice(0, -1),
    present: history.past.at(-1)!,
    future: [history.present, ...history.future],
  }
}

export function redo<T>(history: History<T>): History<T> {
  const [next, ...future] = history.future
  if (next === undefined) return history
  return { past: [...history.past, history.present], present: next, future }
}
