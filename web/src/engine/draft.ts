import { otherSide, type ActionKind, type Side } from './types.ts'

export interface Turn {
  kind: ActionKind
  /** True when it belongs to the team that picks first. */
  first: boolean
}

/** The real order: F is the team with first pick, S the other one. */
const ORDER = {
  ban: ['FSFSFS', 'SFSF'],
  pick: ['FSSFFS', 'SFFS'],
}

const phase = (kind: ActionKind, index: 0 | 1): Turn[] =>
  [...ORDER[kind][index]!].map((team) => ({ kind, first: team === 'F' }))

export const TURNS: readonly Turn[] = [
  ...phase('ban', 0),
  ...phase('pick', 0),
  ...phase('ban', 1),
  ...phase('pick', 1),
]

export const turnSide = (slot: number, firstPick: Side): Side =>
  TURNS[slot]!.first ? firstPick : otherSide(firstPick)

/** Positions in the draft of one team's picks or bans, in order. */
export const slotsOf = (kind: ActionKind, side: Side, firstPick: Side): number[] =>
  TURNS.flatMap((turn, slot) =>
    turn.kind === kind && turnSide(slot, firstPick) === side ? [slot] : [],
  )
