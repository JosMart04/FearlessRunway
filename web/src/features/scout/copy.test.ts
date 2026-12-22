import { describe, expect, it } from 'vitest'
import { examplePlanner, idOf } from '../../data/example.ts'
import { exampleScout } from '../../data/example-scout.ts'
import { isScout, type Tendency } from '../../data/scout.ts'
import { countOf, spreadOf, stagesOf } from '../../engine/scout.ts'
import { GLOSSARY, textOf, type Part } from '../../ui/glossary.ts'
import {
  answerCopy,
  changeCopy,
  commonRoleCopy,
  continuityCopy,
  excludedCopy,
  holderCopy,
  holdersOf,
  noTendencyCopy,
  objectivesCopy,
  patternParts,
  spreadCopy,
  stageAnswerCopy,
  starterCopy,
  strongLuckParts,
  weakLuckCopy,
} from './copy.ts'
import { matchupCopy } from './matchup.ts'

const [harbor, summit] = exampleScout.teams as [(typeof exampleScout.teams)[0], (typeof exampleScout.teams)[0]]
const nameOf = (id: string) => (id === 'x' ? 'Ahri' : 'an unknown champion')
const [us, them] = examplePlanner.teams as [(typeof examplePlanner.teams)[0], (typeof examplePlanner.teams)[0]]

it('the invented report fits the invented teams', () => {
  expect(isScout(exampleScout, examplePlanner.teams.map((team) => team.name))).toBe(true)
  expect(isScout(exampleScout, ['Summit', 'Harbor'])).toBe(false)
  expect(isScout({ ...exampleScout, schema: 2 }, ['Harbor', 'Summit'])).toBe(false)
  expect(isScout(null, [])).toBe(false)
})

describe('a pattern as a sentence', () => {
  const says = (kind: Tendency['kind'], subject: string) =>
    answerCopy('Summit', { kind, subject } as Tendency, [1, 3], nameOf)

  it.each([
    ['side', 'blue', 'Summit ends up on blue side 33% of the time.'],
    ['order', 'second', 'Summit ends up picking second 33% of the time.'],
    ['first_pick', 'bot', "Summit's first pick goes to bot 33% of the time."],
    ['last_pick', 'top', "Summit's last pick goes to top 33% of the time."],
    ['ban', 'x', 'Summit bans Ahri 33% of the time.'],
    ['ban_role', 'mid', 'Summit spends two or more bans on mid champions 33% of the time.'],
    ['objective', 'rift_herald', 'Summit takes the first Rift Herald 33% of the time.'],
  ] as const)('%s', (kind, subject, sentence) => expect(says(kind, subject)).toBe(sentence))

  it('never shows an ID, not even of a champion without a name', () => {
    expect(textOf(patternParts({ kind: 'ban', subject: '7889d995' }, nameOf))).toBe('Bans an unknown champion')
  })

  it('explains every term it uses', () => {
    const kinds = [['side', 'red'], ['order', 'first'], ['first_pick', 'top'], ['last_pick', 'jungle'], ['ban', 'x'], ['ban_role', 'support'], ['objective', 'dragon'], ['objective', 'void_grub']] as const
    for (const [kind, subject] of kinds) {
      const terms = patternParts({ kind, subject }, nameOf).filter((part): part is Exclude<Part, string> => typeof part !== 'string')
      expect(terms.length).toBeGreaterThan(0)
      for (const { term } of terms) expect(GLOSSARY[term]).toBeTruthy()
    }
  })
})

describe('without a strong tendency', () => {
  it('says why, and never forces one', () => {
    expect(noTendencyCopy(harbor, exampleScout)?.title).toBe('Not enough games to call anything a habit.')
    expect(noTendencyCopy({ ...harbor, games: [] }, exampleScout)?.title).toBe(
      'Harbor has no Example League 2029 games as a team.',
    )
    const none = { ...summit, strong: { passed: 0, byChance: 1 } }
    expect(noTendencyCopy(none, exampleScout)?.title).toBe('Nothing Summit repeats stands out clearly.')
    expect(noTendencyCopy(summit, exampleScout)).toBeNull()
  })
})

describe('luck', () => {
  it('stands next to what passed, and says what the list leaves out', () => {
    expect(textOf(strongLuckParts(exampleScout, summit))).toBe(
      '60 patterns checked, 2 passed as strong. By luck alone, about 1 would.',
    )
    const more = { ...summit, strong: { passed: 5, byChance: 0 } }
    expect(textOf(strongLuckParts(exampleScout, more))).toBe(
      '60 patterns checked, 5 passed as strong. By luck alone, almost none would. The list has two bans at most, so 3 are not in it.',
    )
    expect(weakLuckCopy(summit)).toBe(
      '1 pattern above the league, but not clearly. By luck alone, about 2 would look like this.',
    )
  })
})

it('says in the line that the halves were different', () => {
  expect([changeCopy('up'), changeCopy('down'), changeCopy(null)]).toEqual([
    'More in the second half',
    'Less in the second half',
    null,
  ])
})

it('explains which games do not count', () => {
  const ban = { kind: 'ban', subject: 'x' } as const
  expect(excludedCopy(ban, 47, 61, nameOf)).toBe(
    '47 of 61 games count. In the other 14, Ahri was already gone: played earlier in the series, or banned by the other team.',
  )
  expect(excludedCopy(ban, 61, 61, nameOf)).toBe('All 61 games of the season count.')
  expect(excludedCopy({ kind: 'objective', subject: 'dragon' }, 60, 61, nameOf)).toBe(
    '60 of 61 games count. In the other one, nobody took it.',
  )
})

it('describes where it happened', () => {
  const ban = summit.tendencies[0]!
  const spread = spreadOf(ban, summit.games, (opponent) => opponent === 0)
  expect(spreadCopy(spread, countOf(ban)[0], 'Harbor')).toMatch(
    /^\d+ times, in \d+ series against \d opponents\. Against Harbor: \d+ of \d+ games\.$/,
  )
  expect(spreadCopy({ series: 1, opponents: 1, us: [0, 0] }, 1, 'Harbor')).toBe(
    '1 time, in 1 series against 1 opponent. No games against Harbor.',
  )
})

describe('Games 3, 4 and 5', () => {
  it('always answers with comfort picks', () => {
    expect(stageAnswerCopy(summit, stagesOf(summit), exampleScout).title).toMatch(
      /^Comfort picks go from \d+% in Game 1 to \d+% from Game 3 on\.$/,
    )
  })

  it('does not compare a handful of games', () => {
    expect(stageAnswerCopy(harbor, stagesOf(harbor), exampleScout).title).toBe(
      'Only 2 games from Game 3 on: too few to compare.',
    )
  })

  it('gives each role of a tie its own number', () => {
    const league = [10, 20, 30, 25, 15]
    expect(commonRoleCopy([1, 5, 2, 0, 0], league)).toEqual({ team: 'Jungle, 5 of 8', league: '20% of 100' })
    expect(commonRoleCopy([0, 0, 5, 1, 5], league)).toEqual({
      team: 'Mid and Support, 5 of 11 each',
      league: 'Mid 30%, Support 15% of 100',
    })
    expect(commonRoleCopy([0, 0, 0, 0, 0], league)).toEqual({ team: 'No record', league: null })
  })
})

it('counts who remains, and tells the players from the team', () => {
  expect(continuityCopy(summit, exampleScout).title).toBe('3 of 5 starters remain.')
  const [quillon] = us.starters
  expect(starterCopy({ stays: true, games: 40, record: null }, quillon!, 40)).toBe('Stays, played all 40 games')
  expect(starterCopy({ stays: true, games: 18, record: null }, quillon!, 40)).toBe('Stays, played 18 of 40 games')
  expect(starterCopy({ stays: false, games: 0, record: null }, quillon!, 40)).toBe('New to the team')
  expect(starterCopy({ stays: false, games: 3, record: null }, quillon!, 40)).toBe('Played 3 of 40 games, not the last one')
})

it('calls an objective a habit only when the rule does', () => {
  expect(objectivesCopy(summit, countOf)).toBe('Summit takes the first Rift Herald 70% of the time.')
  expect(objectivesCopy({ ...summit, tendencies: [] }, countOf)).toBe('No first objective is a clear habit of Summit.')
})

it('names who of ours is comfortable on a champion they ban', () => {
  expect(holderCopy(holdersOf(idOf('Nautilus'), us))).toMatch(/^A comfort pick of Junipry: 6 games, last on /)
  expect(holdersOf(idOf('Camille'), us)).toEqual([])
  expect(holderCopy([{ role: 'top', player: 'A', games: 5, lastPlayed: '2030-01-01' }, { role: 'mid', player: 'B', games: 1, lastPlayed: '2030-01-01' }])).toBe(
    'A comfort pick of A (5 games) and B (1 game).',
  )
})

it('says what a new opponent did to the series', () => {
  expect(matchupCopy({ us, them }, { pick: 3, ban: 1 })).toBe(
    'Now Harbor against Summit: 3 picks and 1 ban removed. Undo brings them back.',
  )
  expect(matchupCopy({ us, them }, { pick: 0, ban: 0 })).toBe('Now Harbor against Summit. The series was empty.')
})
