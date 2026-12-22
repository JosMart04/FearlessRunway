import { expect, it } from 'vitest'
import { commit, redo, startHistory, undo } from './history.ts'

const three = commit(commit(startHistory(1), 2), 3)

it('undoes and redoes step by step', () => {
  expect(undo(three).present).toBe(2)
  expect(undo(undo(three)).present).toBe(1)
  expect(redo(undo(three))).toEqual(three)
})

it('stays put at both ends', () => {
  const start = startHistory(1)
  expect(undo(start)).toBe(start)
  expect(redo(three)).toBe(three)
})

it('forgets the undone steps after a new one', () => {
  const branched = commit(undo(three), 9)
  expect(branched).toMatchObject({ past: [1, 2], present: 9, future: [] })
})

it('does not record a step that changes nothing', () => {
  expect(commit(three, 3)).toBe(three)
})
