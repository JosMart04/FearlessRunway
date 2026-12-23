import { describe, expect, it } from 'vitest'
import { examplePlanner, idOf } from '../../data/example.ts'
import { exampleScout } from '../../data/example-scout.ts'
import { isScout, type Count, type Tendency } from '../../data/scout.ts'
import { countOf, spreadOf, stagesOf } from '../../engine/scout.ts'
import { createSeries } from '../../engine/series.ts'
import { squeezeOf } from '../../engine/squeeze.ts'
import { ROLE_NAMES } from '../../ui/format.ts'
import { GLOSSARY, textOf, type Part } from '../../ui/glossary.ts'
import {
  answerCopy,
  assignedCopy,
  assignedLast,
  byResultCopy,
  changeCopy,
  changesCopy,
  commonRoleCopy,
  continuityCopy,
  excludedCopy,
  holderCopy,
  holdersOf,
  lightsBannedCopy,
  luckCaution,
  noTendencyCopy,
  objectivesCopy,
  oneOpponentCopy,
  patternParts,
  rosterCaution,
  spreadCopy,
  squeezeAnswerCopy,
  squeezeCostCopy,
  squeezeCurveCopy,
  squeezeOthersCopy,
  stageAnswerCopy,
  stageLeagueParts,
  stageSampleCopy,
  starterCopy,
  strongLuckParts,
  visionCopy,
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

describe('the side and the draft order, which are not only up to the team', () => {
  const [ban, herald, side, order] = summit.tendencies as [Tendency, Tendency, Tendency, Tendency]

  it('go after every other pattern, and never answer the question', () => {
    expect(assignedLast([side, ban, order, herald]).map(({ kind }) => kind)).toEqual(['ban', 'objective', 'side', 'order'])
    const only = { ...summit, tendencies: [side], strong: { passed: 1, byChance: 1 } }
    expect(noTendencyCopy(only, exampleScout)).toEqual({
      title: 'Nothing else Summit repeats stands out clearly.',
      detail: 'Only the side does, and it goes with the result of the game before. It is below, with both.',
    })
    // The draft order of Summit is about the same after a win and after a loss.
    const both = { ...order, strength: 'strong' as const }
    expect(noTendencyCopy({ ...only, tendencies: [both] }, exampleScout)?.detail).toBe(
      'Only the draft order does. It is below, after a win and after a loss.',
    )
    expect(noTendencyCopy({ ...only, tendencies: [side, both] }, exampleScout)?.detail).toBe(
      'Only the side and the draft order do, and the side goes with the result of the game before. They are below, with both.',
    )
  })

  const after = (won: Count, lost: Count) => ({ first: by([1, 2]), won: by(won), lost: by(lost) })
  const by = (team: Count) => ({ team, league: [1, 2] as Count })

  it('say that they change with the game before only with enough games, far enough apart', () => {
    const { rule } = exampleScout
    expect(assignedCopy(side, after([27, 27], [1, 14]), rule)).toBe(
      'In these games, the side changes a lot with the result of the game before.',
    )
    expect(assignedCopy(order, after([5, 14], [19, 27]), rule)).toBe(
      'In these games, the draft order changes a lot with the result of the game before.',
    )
    // The real counts of Disguised: 73% and 56%.
    expect(assignedCopy(order, after([11, 15], [9, 16]), rule)).toBeNull()
    // Exactly 20 points are enough, and nine games are not.
    expect(assignedCopy(order, after([7, 10], [5, 10]), rule)).not.toBeNull()
    expect(assignedCopy(order, after([69, 100], [50, 100]), rule)).toBeNull()
    expect(assignedCopy(order, after([9, 9], [0, 20]), rule)).toBeNull()
    expect(assignedCopy(ban, after([27, 27], [1, 14]), rule)).toBeNull()
  })

  it('carry the three counts, each next to the league', () => {
    const counts = {
      first: { team: [14, 20], league: [55, 110] },
      won: { team: [27, 27], league: [80, 96] },
      lost: { team: [1, 14], league: [16, 96] },
    } as const
    expect(byResultCopy(structuredClone(counts) as never)).toEqual([
      { when: 'Game 1', team: '14 of 20', league: 'League 50% of 110' },
      { when: 'After a win', team: '27 of 27', league: 'League 83% of 96' },
      { when: 'After a loss', team: '1 of 14', league: 'League 17% of 96' },
    ])
  })
})

describe('luck', () => {
  it('stands next to what passed, and says what the list leaves out', () => {
    expect(textOf(strongLuckParts(exampleScout, summit))).toBe(
      '60 patterns checked, 3 passed as strong. By luck alone, about 1 would.',
    )
    const more = { ...summit, strong: { passed: 5, byChance: 0 } }
    expect(textOf(strongLuckParts(exampleScout, more))).toBe(
      '60 patterns checked, 5 passed as strong. By luck alone, almost none would. The list has two bans at most, so 2 are not in it.',
    )
    expect(weakLuckCopy(summit)).toBe(
      '1 pattern above the league, but not clearly. By luck alone, about 2 would look like this.',
    )
  })
})

describe('right under the answer', () => {
  const withStrong = (passed: number, byChance: number) => luckCaution({ ...summit, strong: { passed, byChance } })

  it('warns when luck alone would give as many', () => {
    expect(withStrong(1, 1)).toBe('Only 1 strong tendency, as many as luck alone would give.')
    expect(withStrong(2, 3)).toBe('Only 2 strong tendencies, fewer than luck alone would give.')
    expect([withStrong(2, 1), withStrong(0, 1)]).toEqual([null, null])
  })

  it('warns when nobody of that team is left', () => {
    const gone = summit.starters.map((starter) => ({ ...starter, stays: false }))
    expect(rosterCaution({ ...summit, starters: gone })).toBe('None of the 5 starters of 2027 finished 2026 with Summit.')
    expect([rosterCaution(summit), rosterCaution({ ...summit, games: [], starters: gone })]).toEqual([null, null])
  })
})

it('says in the line that it was mostly one opponent', () => {
  // The games of the first series are against Harbor.
  expect(oneOpponentCopy({ ...summit.tendencies[0]!, seen: [0, 1, 2] }, summit, exampleScout)).toBe('3 of 3 against Harbor')
  expect(oneOpponentCopy(summit.tendencies[0]!, summit, exampleScout)).toBeNull()
})

it('lists the lights they ban, or says that there is none', () => {
  expect(lightsBannedCopy(summit, us, exampleScout, 2)).toBe(
    'Comfort picks of Harbor that Summit banned in the Example League 2029, 8 points or more over the league.',
  )
  expect(lightsBannedCopy(summit, us, exampleScout, 0)).toBe('Summit banned no comfort pick of Harbor 8 points or more over the league.')
})

describe('squeeze', () => {
  const report = squeezeOf(createSeries(), { us, them }, 0, examplePlanner.curve)
  const none = { runways: [], lists: [], unknown: [], decided: [], costUnknown: [] }

  it('answers with a count, never with advice', () => {
    expect(squeezeAnswerCopy(report, 'Summit', 0)).toBe("Summit's shortest runway in Game 1 is Top: 7 comfort picks.")
    // Right under the question, which has said the rest.
    expect(squeezeAnswerCopy(report, 'Summit', 0, true)).toBe('Top in Game 1: 7 comfort picks.')
    expect(squeezeAnswerCopy({ ...none, decided: [report.runways[0]!.runway] }, 'Summit', 1)).toBe('Every Summit role has picked in Game 2.')
    expect(squeezeAnswerCopy({ ...none, unknown: report.unknown }, 'Summit', 0)).toBe("Not enough games in this data to measure Summit's runways in Game 1.")
  })

  it('says who has picked before saying that somebody cannot be measured', () => {
    // As with the example series: four of them have picked, and the fifth has no games in the role.
    const [first, ...rest] = report.runways.map(({ runway }) => runway)
    const decided = [first!, ...rest.slice(0, 2)]
    const unknown = report.unknown.slice(0, 1)
    const [name] = [`${ROLE_NAMES[unknown[0]!.starter.role]} ${unknown[0]!.starter.player}`]
    const four = { ...none, decided, unknown }
    expect(squeezeAnswerCopy(four, 'Summit', 3)).toBe(
      `${new Intl.ListFormat('en-US').format(decided.map(({ starter }) => ROLE_NAMES[starter.role]))} have already picked for Summit in Game 4.`,
    )
    expect(squeezeOthersCopy(four)).toBe(`${name} has not, and there are not enough games to measure it.`)
    expect(squeezeAnswerCopy({ ...four, decided: [first!] }, 'Summit', 3)).toMatch(/^\w+ has already picked for Summit in Game 4\.$/)
    // The one that is left can be on a list of the coach, too.
    expect(squeezeOthersCopy({ ...none, unknown })).toBe('')
  })

  it('gives the curve with the picks behind it', () => {
    const at = (left: number, now: number, without: number, isAnswer = false) =>
      squeezeCurveCopy({ ...report.runways[0]!, runway: { ...report.runways[0]!.runway, left }, now: { rate: now, picks: 200 }, without: { rate: without, picks: 100 } }, isAnswer)
    expect(at(7, 0.8, 0.75)).toBe(
      'With 7 options, pros picked a comfort champion 80% of the time (200 picks). With 6, 75% (100 picks).',
    )
    expect(at(8, 0.8, 0.8)).toBe(
      'With 8 options or 7, pros picked a comfort champion 80% of the time (200 picks): one fewer changes nothing.',
    )
    // Under the answer, which has just said that they are comfort picks. The numbers and their picks are all there.
    expect(at(7, 0.8, 0.75, true)).toBe('With 7, pros picked one of them 80% of the time (200 picks). With 6, 75% (100).')
    expect(at(8, 0.8, 0.8, true)).toBe('With 8 or 7, pros picked one of them 80% of the time (200 picks): one fewer changes nothing.')
    expect(at(1, 0.8, 0.5, true)).toBe('This is the last one. With 1 option, pros picked a comfort champion 80% of the time (200 picks).')
  })

  it('says the cost without calling the unknown free', () => {
    expect(squeezeCostCopy([])).toBe('Costs us nothing in this data')
    expect(squeezeCostCopy(['mid'])).toBe('Costs us one option: Mid')
    expect(squeezeCostCopy(['mid', 'bot'])).toBe('Costs us 2 options: Mid, Bot')
  })
})

it('names the place that stands out on the map, or that none does', () => {
  expect(visionCopy(summit)).toEqual({
    title: 'Summit wards one place more than the league: river at mid lane.',
    detail: '2.2 Control Wards per game (88 in 40 games). League 1.1 (198 in 180).',
  })
  expect(visionCopy(harbor)?.title).toBe('No warding spot of Harbor stands out over the league.')
  expect(visionCopy({ ...harbor, vision: null })).toBeNull()
})

it('says in the line that the halves were different', () => {
  expect([changeCopy('up'), changeCopy('down'), changeCopy(null)]).toEqual([
    'More in the second half',
    'Less in the second half',
    null,
  ])
})

it('what changed says how many luck would give before showing any', () => {
  expect(changesCopy(summit, exampleScout)).toEqual({
    title: '2 of 52 patterns moved 20 points or more between halves.',
    detail: 'Luck alone would give about 3. The ones that moved further from the league go first.',
  })
  expect(changesCopy(harbor, exampleScout)).toBeNull()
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
      /^Comfort picks: \d+% in Game\u00a01 and \d+% from Game\u00a03 on\.$/,
    )
    // The rates of the league go in the sentence, or right under it, and its picks always do.
    expect(stageSampleCopy(stagesOf(summit))).toMatch(/^\d+ of \d+ picks in \d+ series, then \d+ of \d+ in \d+\.$/)
    expect(textOf(stageLeagueParts([76, 100], [71, 100], true))).toBe('League: 76% of 100 picks to 71% of 100.')
    expect(textOf(stageLeagueParts([76, 100], [71, 100], false))).toBe('League: 100 picks, then 100.')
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
  expect(holderCopy(holdersOf(idOf('Nautilus'), us))).toMatch(/^Comfort pick of Junipry: 6 games, last \w{3} \d+\.$/)
  expect(holdersOf(idOf('Camille'), us)).toEqual([])
  expect(holderCopy([{ role: 'top', player: 'A', games: 5, lastPlayed: '2030-01-01' }, { role: 'mid', player: 'B', games: 1, lastPlayed: '2030-01-01' }])).toBe(
    'Comfort pick of A (5 games) and B (1 game).',
  )
})

it('says what a new opponent did to the series', () => {
  expect(matchupCopy({ us, them }, { pick: 3, ban: 1 })).toBe(
    'Now Harbor against Summit: 3 picks and 1 ban removed. Undo brings them back.',
  )
  expect(matchupCopy({ us, them }, { pick: 0, ban: 0 })).toBe('Now Harbor against Summit. The series was empty.')
})
