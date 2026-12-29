import { expect, it } from 'vitest'
import { applyNotes } from './crew.ts'
import { lineups, play, starter } from './fixtures.ts'
import { roleToSee } from './headline.ts'
import { createSeries } from './series.ts'
import type { RecordLight, Starter } from './types.ts'

const long = 'abcdefghij'
const known = (role: 'top' | 'jungle' | 'mid' | 'bot' | 'support', pool: string) => starter(role, pool, { windowGames: 40 })
const all = { top: known('top', long), jungle: known('jungle', long), mid: known('mid', long), bot: known('bot', long), support: known('support', long) }

it('goes to our first alert, critical before low, and never to one of the opponent', () => {
  // Bot is low from Game 1, and Mid turns critical in Game 2.
  const ours = { ...all, bot: known('bot', 'WXYZ'), mid: known('mid', 'ABC') }
  const theirs = { top: known('top', 'Q') }
  expect(roleToSee(createSeries(), lineups(ours, theirs))).toEqual({ role: 'mid', hasAlert: true })
  const planned = play([[1, 'us', 'pick', 'A', 'mid']])
  expect(roleToSee(planned, lineups(ours, theirs))).toEqual({ role: 'mid', hasAlert: true })
  expect(roleToSee(createSeries(), lineups({ ...all, bot: known('bot', 'WXYZ') }, theirs))).toEqual({ role: 'bot', hasAlert: true })
  expect(roleToSee(createSeries(), lineups(all, theirs)).hasAlert).toBe(false)
})

it('goes to the shortest one that is known without an alert, and somewhere when nobody is', () => {
  const nobody = (role: 'top' | 'jungle' | 'mid' | 'bot' | 'support') => starter(role, '', { player: 'New', recordedGames: 0, windowGames: 0 })
  const ours = { ...all, top: nobody('top'), jungle: known('jungle', 'ABCDEFG') }
  expect(roleToSee(createSeries(), lineups(ours))).toEqual({ role: 'jungle', hasAlert: false })
  const none = { top: nobody('top'), jungle: nobody('jungle'), mid: nobody('mid'), bot: nobody('bot'), support: nobody('support') }
  expect(roleToSee(createSeries(), lineups(none))).toEqual({ role: 'top', hasAlert: false })
  // Of these, the one that the staff has written something of.
  const written = applyNotes(none.bot as Starter<RecordLight>, [{ championId: 'X', change: 'practice', marked: false }])
  expect(roleToSee(createSeries(), lineups({ ...none, bot: written }))).toEqual({ role: 'bot', hasAlert: false })
})
