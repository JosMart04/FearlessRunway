import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { exampleScout } from '../../data/example-scout.ts'
import { idOf } from '../../data/example.ts'
import type { Scout } from '../../data/scout.ts'
import { banWarning, fewGamesCopy, uncheckedCopy } from './ban-warning.ts'

const [HARBOR, SUMMIT] = [0, 1]

describe('a champion that the opponent bans more than the league', () => {
  it('goes with its sample, the league and what changed', () => {
    expect(banWarning(exampleScout, SUMMIT, idOf('Orianna'))).toEqual({
      text: 'Summit banned it in 10 of the 30 games of the Example League 2029 where it could (33%). League: 13% of 160. More in the second half: 0 of 15, then 10 of 15. League 13% of 80, then 13% of 80.',
      short: 'Summit bans it more than the league, 10 of 30 against 13% of 160',
    })
  })

  it('is nothing of the ones that it does not', () => {
    expect(banWarning(exampleScout, SUMMIT, idOf('Ahri'))).toBeNull()
    // The bans are of a team, and not of whoever plays.
    expect(banWarning(exampleScout, HARBOR, idOf('Orianna'))).toBeNull()
  })

  it('never says that nobody bans it without having looked', () => {
    expect(uncheckedCopy('LYON')).toBe('The bans of LYON could not be checked.')
    expect(fewGamesCopy(exampleScout, HARBOR)).toBe(
      'Harbor has 12 games in the Example League 2029: not enough to say what it bans.',
    )
    expect(fewGamesCopy(exampleScout, SUMMIT)).toBeNull()
  })
})

/** The published file, local only: git ignores it. */
const FILE = new URL('../../../../derived/web/scout.json', import.meta.url)

it.skipIf(!existsSync(FILE))('every real one passes the rule of Scout, and says its two samples', () => {
  const scout = JSON.parse(readFileSync(FILE, 'utf-8')) as Scout
  const all = scout.teams.flatMap(({ bans }, team) => bans.map(({ subject }) => banWarning(scout, team, subject)!))
  expect(all.length).toBeGreaterThan(20)
  for (const { text } of all) {
    const [, times, total, rate, league] = /banned it in (\d+) of the (\d+) games .* \((\d+)%\)\. League: (\d+)% of \d+\./.exec(text)!
    expect(Number(times)).toBeGreaterThanOrEqual(scout.rule.times)
    expect(Number(total)).toBeGreaterThanOrEqual(scout.rule.games)
    // Both are rounded, so the eight points can show as seven.
    expect(Number(rate) - Number(league)).toBeGreaterThanOrEqual(scout.rule.points - 1)
  }
})
