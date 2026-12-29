/**
 * How wide a column of the view of one role is, and what fits over it. The style sheet shares the room between the
 * columns and cannot know the names, so what depends on both is here.
 */

/** Room of the screen that no column has: its sides, the names of the games, the numbers and what goes before the box. */
const GAMES = 68
const NUMBERS = 104
const BEFORE_BOX = 34
const WIDEST = 1720
/** The box has a question and two buttons, however few champions it has. */
export const BOX = 300
/** Narrower than this, a mark is on the next one and is hard to press. */
const NARROWEST = 26
/** Width of a letter of the narrow font at 14 px, and what has to stay between two names. */
const LETTER = 5.9
const BETWEEN = 4

interface Source {
  width: number
  /** Names of the columns, in the order that they are drawn. */
  left: string[]
  right: string[]
}

export interface Layout {
  /** The names stand up, and the pictures leave their place to them. */
  isLeftTight: boolean
  isRightTight: boolean
  /** How many of the columns on the left there is no room for. */
  over: number
}

/** A name of two words takes two lines when it has to. */
const lengthOf = (name: string) => Math.max(...name.split(' ').map((word) => word.length)) * LETTER

const collide = (names: string[], column: number) =>
  names.some((name, index) => index > 0 && (lengthOf(name) + lengthOf(names[index - 1]!)) / 2 + BETWEEN > column)

export function layoutOf({ width, left, right }: Source): Layout {
  const sides = width >= 1440 ? 48 : 32
  const room = Math.min(width, WIDEST) - sides - GAMES - NUMBERS - (right.length > 0 ? BEFORE_BOX : 0)
  // Every column is as wide as the others, unless the box would be too narrow for what it says.
  const each = room / (left.length + right.length)
  const isBoxAlone = right.length > 0 && each * right.length < BOX
  const leftRoom = isBoxAlone ? room - BOX : room - each * right.length
  const [ofLeft, ofRight] = [leftRoom / left.length, isBoxAlone ? BOX / right.length : each]
  return {
    isLeftTight: collide(left, ofLeft),
    isRightTight: collide(right, ofRight),
    over: Math.max(0, left.length - Math.floor(leftRoom / NARROWEST)),
  }
}
