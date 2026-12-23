import type { Choice, Edge } from '../../engine/selection.ts'

const WHO: Record<Choice, Record<'1' | '-1', string>> = {
  side: { '1': 'Blue side', '-1': 'Red side' },
  order: { '1': 'Picking first', '-1': 'Picking second' },
}
const NAMES: Record<Choice, string> = { side: 'the side', order: 'the draft order' }

/** It says what the season shows, never what to choose. */
export function edgeCopy(edge: Record<Choice, Edge>): string {
  if (edge.side === 0 && edge.order === 0) return 'No clear edge in either one.'
  const clear = (['side', 'order'] as const).filter((choice) => edge[choice] !== 0)
  const said = clear.map((choice) => `${WHO[choice][`${edge[choice] as 1 | -1}`]} won clearly more.`)
  const [open] = (['side', 'order'] as const).filter((choice) => edge[choice] === 0)
  return [...said, open && `No clear edge in ${NAMES[open]}.`].filter(Boolean).join(' ')
}

/** The one line of the closed part: what is clear in the league or, without that, with this team. */
export function selectionTitleCopy(league: Record<Choice, Edge>, team: Record<Choice, Edge> | null, name: string): string {
  const isClear = (edge: Record<Choice, Edge> | null) => edge !== null && (edge.side !== 0 || edge.order !== 0)
  if (isClear(league)) return `First Selection: ${teamEdgeCopy(league)}.`
  if (isClear(team)) return `First Selection: with ${name}, ${teamEdgeCopy(team!)}.`
  return 'First Selection: no clear edge in the side or the draft order.'
}

export const teamEdgeCopy = (edge: Record<Choice, Edge>): string => {
  const text = edgeCopy(edge)
  return text[0]!.toLowerCase() + text.slice(1).replace(/\.$/, '')
}
