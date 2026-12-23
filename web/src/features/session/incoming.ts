import type { Planner } from '../../data/planner.ts'
import { isOriginal, read, write, type Double, type Known, type Problem, type Work } from './saved.ts'

/** Work that somebody brings, in a file or in a link. */
export interface Incoming {
  work: Work
  /** Who is in two spots in it. Opening it settles that with a swap, so it is asked first. */
  doubles: Double[]
}

/** All of it is right, or none of it is opened. Unlike what this browser saved, somebody still has it. */
export function check(text: string, known: Known): Incoming | { problem: Exclude<Problem, 'two-spots'> } {
  const first = read(text, known)
  const problem = first.problems.find((one) => one !== 'two-spots')
  if (problem) return { problem }
  const { plan, game } = first.doubles.length > 0 ? read(text, known, { swap: true }) : first
  return { work: { plan, game }, doubles: first.doubles }
}

/**
 * What to do with a shared plan. It never takes the place of anything of this person without asking, not even
 * of something saved that this app could not read.
 */
export function stepFor(
  { work, doubles }: Incoming,
  mine: Work,
  /** The browser keeps something, and opening the plan would write over it. */
  hasSaved: boolean,
  planner: Planner,
): 'open' | 'ask' | 'same' {
  if (doubles.length > 0) return 'ask'
  const textOf = ({ plan }: Work) => write({ plan, game: 0 }, planner)
  // Somebody goes back to the link in the chat: there is nothing to choose.
  if (textOf(work) === textOf(mine)) return 'same'
  return hasSaved || !isOriginal(mine.plan, planner) ? 'ask' : 'open'
}
