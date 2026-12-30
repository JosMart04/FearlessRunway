import { describe, expect, it } from 'vitest'
import { exampleScout } from '../../data/example-scout.ts'
import { examplePlanner as planner, idOf } from '../../data/example.ts'
import type { Scout } from '../../data/scout.ts'
import { applyNotes, rosterOf, type Note } from '../../engine/crew.ts'
import { exampleSeries } from '../../engine/example.ts'
import { HAS_REAL_DATA, realData } from '../../engine/real-data.ts'
import { seriesToLoad } from '../../engine/real-opponent.ts'
import { starterOf } from '../../engine/runway.ts'
import { place, type Series } from '../../engine/series.ts'
import type { RecordLight, Role, Starter } from '../../engine/types.ts'
import { lineupsOf, planReducer, startPlan, type Plan } from '../runway/plan.ts'
import { onPaper, sheetOf, sheetText, type Sheet } from './sheet.ts'

const reduce = planReducer(planner.teams)
const sheet = (plan: Plan, scout: Scout | null = exampleScout) =>
  sheetOf({ plan, planner, scout, lineups: lineupsOf(rosterOf(planner.teams, plan.crew, null), plan) })
const start = startPlan().present
const put = (series: Series, game: number, slot: number, name: string, role: Role | null): Series => {
  const result = place(series, game, slot, { championId: idOf(name), role })
  if (!result.ok) throw new Error(result.reason)
  return result.series
}
const rowOf = (plan: Plan, team: number, role: number) => sheet(plan).teams[team]!.rows[role]!

describe('the numbers of the sheet', () => {
  it('carry their sample and the league', () => {
    const mid = rowOf(start, 0, 2)
    expect(mid).toMatchObject({ player: 'Ternby', pool: '6 comfort picks, 34 games', league: 'Median 9, 10 players' })
    expect(mid.cells.map(({ options }) => options)).toEqual(['6', '6', '6', '6', '6'])
  })

  it('say what is not known instead of a number', () => {
    expect(rowOf(start, 0, 0)).toMatchObject({ player: 'Quillon', pool: 'No games in this data' })
    expect(rowOf(start, 0, 0).cells[0]).toMatchObject({ options: '–', alert: null })
    expect(rowOf(start, 1, 4).pool).toBe('New role: 58 games, usually as top')
    expect(rowOf(start, 1, 1).pool).toBe('3 comfort picks, only 9 games')
  })

  it('tell what the coach wrote from the record', () => {
    const crew = {
      seats: {},
      notes: {
        'example-quillon:top': [{ championId: idOf('Gnar'), change: 'added' as const, marked: false }],
        'example-ternby:mid': [{ championId: idOf('Azir'), change: 'removed' as const, marked: false }],
      },
    }
    const plan = { ...start, crew }
    expect(rowOf(plan, 0, 0).pool).toBe('1 champion: added by you')
    expect(rowOf(plan, 0, 2).pool).toBe('5 champions: 6 comfort picks, and you removed 1, 34 games')
    expect(sheet(plan).curve).toMatch(/These percentages describe the pools in this data, before your changes\.$/)
    expect(sheet(start).curve).not.toMatch(/your changes/)
  })
})

describe('what is to practice, on the sheet', () => {
  const marks = (...names: string[]) => names.map((name) => ({ championId: idOf(name), change: 'practice' as const, marked: false }))
  const of = (notes: Record<string, ReturnType<typeof marks>>, series = start.series) => sheet({ ...start, series, crew: { seats: {}, notes } })

  it('is there only once something is marked', () => {
    expect(sheet(start).practice).toEqual([])
    expect(sheetText(sheet(start))).not.toContain('TO PRACTICE')
  })

  it('has one line for each of our players, with the games where it is open and the picks of the pros', () => {
    const series = put(start.series, 2, 6, 'Ryze', 'support')
    const one = of({ 'example-ternby:mid': marks('LeBlanc', 'Ryze'), 'example-quillon:top': marks('Camille') }, series)
    const total = planner.champions.reduce((sum, { picks }) => sum + (picks?.[2] ?? 0), 0)
    expect(one.practice.map(({ who }) => who)).toEqual(['Top Quillon', 'Mid Ternby'])
    expect(one.practice[1]!.champions).toEqual([
      `LeBlanc (open in all 5 games; 10 of ${total} picks)`,
      `Ryze (open in Games 1 and 2, Junipry picks it in Game 3; 13 of ${total} picks)`,
    ])
    expect(one.teams[0]!.rows[2]!.pool).toBe('6 comfort picks and 2 to practice, 34 games')
    // Of a player without games it still says so, and neither an alert nor an estimate comes out of a mark.
    const top = one.teams[0]!.rows[0]!
    expect(top.pool).toBe('No games in this data, 1 to practice')
    expect(top.cells.map(({ options, alert, ahead }) => [options, alert, ahead])).toEqual(Array(5).fill(['1', null, null]))
    expect(one.alerts.some(({ who }) => who === 'Top Quillon')).toBe(false)
    expect(one.terms).toContain('Champions that you marked to practice count too, and are not comfort picks in this data.')
    const text = sheetText(one)
    expect(text).toContain('TO PRACTICE\nMarked by the coach:')
    expect(text).toContain('- Mid Ternby: LeBlanc (open in all 5 games')
  })

  it('counts at the turn of its player, as the view of one role: what somebody takes after it was still open there', () => {
    const total = planner.champions.reduce((sum, { picks }) => sum + (picks?.[2] ?? 0), 0)
    const says = (series: Series) => of({ 'example-ternby:mid': marks('Ryze') }, series).practice[0]!.champions[0]
    const ternby = put(start.series, 2, 9, 'Azir', 'mid')
    // Before their turn, by the opponent.
    expect(says(put(ternby, 2, 7, 'Ryze', 'mid'))).toBe(`Ryze (open in Games 1 and 2, Vespery picks it in Game 3; 13 of ${total} picks)`)
    // And after it, by the opponent, by somebody of the same team and with a ban, which closes no other game.
    expect(says(put(ternby, 2, 11, 'Ryze', 'mid'))).toBe(
      `Ryze (open in Games 1 to 3, Vespery picks it in Game 3, after Ternby's turn; 13 of ${total} picks)`,
    )
    expect(says(put(ternby, 2, 10, 'Ryze', 'support'))).toBe(
      `Ryze (open in Games 1 to 3, Junipry picks it in Game 3, after Ternby's turn; 13 of ${total} picks)`,
    )
    expect(says(put(ternby, 2, 12, 'Ryze', null))).toBe(
      `Ryze (open in all 5 games, Summit bans it in Game 3, after Ternby's turn; 13 of ${total} picks)`,
    )
    // Their own pick is said too: on paper there is no drawing to see it in.
    expect(says(put(start.series, 2, 9, 'Ryze', 'mid'))).toBe(`Ryze (open in Games 1 to 3, Ternby picks it in Game 3; 13 of ${total} picks)`)
  })

  it.skipIf(!HAS_REAL_DATA)('says of Loki what the view of Mid says', () => {
    const { planner, replays, lineupsOf, teamsOf, idOf } = realData()
    const notes = ['Taliyah', 'Corki', 'Azir'].map((name): Note => ({ championId: idOf(name), change: 'practice', marked: false }))
    const lineups = lineupsOf('Cloud9', 'LYON')
    const real = seriesToLoad(replays, teamsOf('Cloud9', 'LYON'), lineups)!
    const series = exampleSeries(lineups, 'bo5', real)
    const mid = applyNotes(starterOf(lineups, 'us', 'mid') as Starter<RecordLight>, notes)
    const marked = { ...lineups, us: { ...lineups.us, starters: lineups.us.starters.map((one) => (one.role === 'mid' ? mid : one)) } }
    const plan = { ...start, teams: teamsOf('Cloud9', 'LYON'), series }
    const one = sheetOf({ plan, planner, scout: null, lineups: marked, replays: { kind: 'ready', series: replays } })
    const [{ who, champions }] = one.practice as [Sheet['practice'][number]]
    expect(who).toBe('Mid Loki')
    const starting = (name: string) => champions.find((text) => text.startsWith(name))
    expect(starting('Taliyah')).toBe("Taliyah (open in all 5 games, Saint picks it in Game 5, after Loki's turn; 66 of 872 picks)")
    expect(starting('Corki')).toMatch(/^Corki \(open in Games 1 to 3, Yeon picks it in Game 3, after Loki's turn; \d+ of 872 picks\)$/)
    expect(starting('Azir')).toMatch(/^Azir \(open in all 5 games; \d+ of 872 picks\)$/)
    expect(sheetText(one)).toContain("Saint picks it in Game 5, after Loki's turn; 66 of 872 picks)")
  })

  it('has nothing of the opponent: nobody plans here what they practice', () => {
    expect(of({ 'example-vespery:mid': marks('Ryze') }).practice).toEqual([])
  })

  it('cuts a long list on paper, says how many are left, and keeps them all in the text', () => {
    const six = ['A', 'B', 'C', 'D', 'E', 'F']
    expect(onPaper(six)).toBe('A, B, C, D, and 2 more.')
    expect(onPaper(six.slice(0, 4))).toBe('A, B, C, D.')
  })
})

describe('the plan on the sheet', () => {
  let series = put(start.series, 0, 6, 'Orianna', 'mid')
  series = put(series, 1, 7, 'Syndra', 'mid')
  series = put(series, 2, 6, 'Azir', 'mid')
  series = put(series, 3, 1, 'Ahri', null) // The rival picks first in Game 4, so our first ban is the second turn.
  const plan = { ...start, series }

  it('has the picks and bans of each game, and one line per runway that falls short', () => {
    const { teams, alerts } = sheet(plan)
    expect(teams[0]!.rows[2]!.cells.map(({ pick }) => pick)).toEqual(['Orianna', 'Syndra', 'Azir', null, null])
    expect(teams[0]!.bans).toEqual([[], [], [], ['Ahri'], []])
    expect(alerts).toContainEqual({
      side: 'us',
      who: 'Mid Ternby',
      text: 'Low in Game 3 with 4 left, and in Game 5 with 3 left. Critical in Game 4 with 2 left.',
    })
  })

  it('says games in a row with the same number once', () => {
    // Frog and nobody else: a list of four that loses one in Game 1.
    const notes = ['Gnar', 'Ornn', 'Jax', 'Renekton'].map((name) => ({
      championId: idOf(name),
      change: 'added' as const,
      marked: false,
    }))
    const listed = { ...start, crew: { seats: {}, notes: { 'example-quillon:top': notes } } }
    const alertOf = (one: Plan) => sheet(one).alerts.find(({ who }) => who === 'Top Quillon')!.text
    expect(alertOf(listed)).toBe('Low in Games 1 to 5 with 4 left.')
    const first = put(start.series, 0, 6, 'Gnar', 'top')
    expect(alertOf({ ...listed, series: first })).toBe('Low in Game 1 with 4 left, and in Games 2 to 5 with 3 left.')
    const second = put(first, 3, 7, 'Ornn', 'top')
    expect(alertOf({ ...listed, series: second })).toBe(
      'Low in Game 1 with 4 left, and in Games 2 to 4 with 3 left. Critical in Game 5 with 2 left.',
    )
    const third = put(second, 1, 7, 'Jax', 'top')
    expect(alertOf({ ...listed, series: third })).toBe(
      'Low in Game 1 with 4 left, and in Game 2 with 3 left. Critical in Games 3 and 4 with 2 left, and in Game 5 with 1 left.',
    )
  })

  it('says when a pick no longer holds', () => {
    const broken = { ...plan, series: put(series, 0, 7, 'Azir', 'mid') }
    expect(sheet(broken).teams[0]!.rows[2]!.cells[2]).toMatchObject({ pick: 'Azir', broken: true })
    expect(sheet(broken).alerts[0]!.text).toMatch(/Azir in Game 3 no longer holds: played in Game 1\.$/)
  })

  it('says when a ban no longer holds, in the table, in the alerts and in the text', () => {
    let both = put(start.series, 1, 1, 'Vi', null) // The rival picks first in Game 2.
    both = put(both, 1, 3, 'Ahri', null)
    expect(sheet({ ...start, series: both }).teams[0]!.brokenBans).toEqual([[], [], [], [], []])
    both = put(both, 0, 6, 'Vi', 'jungle')
    const one = sheet({ ...start, series: both })
    expect(one.teams[0]!.bans[1]).toEqual(['Vi', 'Ahri'])
    expect(one.teams[0]!.brokenBans).toEqual([[], ['Vi'], [], [], []])
    expect(one.teams[1]!.brokenBans).toEqual([[], [], [], [], []])
    expect(one.alerts).toContainEqual({
      side: 'us',
      who: 'bans',
      text: 'Vi in Game 2 no longer holds: played in Game 1.',
    })
    const text = sheetText(one)
    expect(text).toContain('Bans: G2 Vi (no longer possible), Ahri\n')
    expect(text).toContain('Harbor bans: Vi in Game 2 no longer holds: played in Game 1.')
  })

  it('names the plan only when there are two', () => {
    expect(sheet(plan).detail).toMatch(/^Best of 5\. Comfort picks counted for Jan 20, 2030, from Example League 2029\. Last game used: Dec 11, 2029\.$/)
    const { present } = reduce(startPlan(plan), { type: 'version', to: 'b' })
    expect(sheet(present).detail).toMatch(/^Best of 5, Plan B\./)
  })
})

describe('what the opponent repeats', () => {
  it('has three at most, the strong ones first, each with its sample and the league', () => {
    const { tendencies } = sheet(start)
    expect(tendencies!.items.length).toBeLessThanOrEqual(3)
    for (const { sample } of tendencies!.items) expect(sample).toMatch(/^\d+ of .*\. League \d+% of \d+ games\.$/)
    const weak = tendencies!.items.map(({ asides }) => asides.some((text) => text.startsWith('Weaker signal')))
    expect(weak).toEqual(weak.toSorted((a, b) => Number(a) - Number(b)))
    expect(tendencies!.about.join(' ')).toMatch(/patterns checked, \d+ passed as strong\. By luck alone/)
  })

  it('completes with weaker signals, by their name, and never makes one up', () => {
    const only = structuredClone(exampleScout)
    const team = only.teams.at(-1)!
    team.tendencies.forEach((tendency, index) => (tendency.strength = index === 1 ? 'strong' : 'lean'))
    const items = sheet(start, only).tendencies!.items
    expect(items[0]!.asides.join(' ')).not.toMatch(/Weaker signal/)
    expect(items.slice(1).every(({ asides }) => asides[0] === 'Weaker signal: it can be luck.')).toBe(true)
    team.tendencies = []
    team.strong = { passed: 0, byChance: 1 }
    const nothing = sheet(start, only).tendencies!
    expect(nothing.items).toEqual([])
    expect(nothing.about[0]).toMatch(/^Nothing Summit repeats stands out clearly\./)
  })
})

describe('the side and the draft order on the sheet', () => {
  const withSide = (keep: (kind: string) => boolean) => {
    const scout = structuredClone(exampleScout)
    const team = scout.teams.at(-1)!
    // First in the file, as if it were the strongest.
    team.tendencies = team.tendencies
      .toSorted((a, b) => Number(b.kind === 'side') - Number(a.kind === 'side'))
      .filter(({ kind }) => keep(kind))
    return sheet(start, scout).tendencies!.items
  }

  it('stay out while the opponent repeats anything else', () => {
    const items = withSide(() => true)
    expect(items.map(({ title }) => title)).toHaveLength(2)
    expect(items.map(({ title }) => title).join(' ')).not.toMatch(/side|picking/)
  })

  it('go with what happened in the game before when there is nothing else', () => {
    const [side] = withSide((kind) => kind === 'side')
    expect(side!.title).toMatch(/^Summit ended up on blue side/)
    expect(side!.asides[0]).toBe('In these games, the side changes a lot with the result of the game before.')
    expect(side!.asides[1]).toMatch(/^Game 1: \d+ of \d+\. League \d+% of \d+\. After a win: .* After a loss: /)
    // The draft order hardly moves with it: only the counts, and nothing concluded from them.
    const [order] = withSide((kind) => kind === 'order')
    expect(order!.asides.join(' ')).not.toMatch(/changes a lot/)
    expect(order!.asides[0]).toMatch(/^Game 1: \d+ of \d+\. /)
  })
})

describe('our comfort picks that the opponent tends to ban', () => {
  it('are the ones of Scout, without those that are already a tendency, each with the league', () => {
    // Nautilus is the first tendency of Summit, so only Orianna is left, with both halves.
    expect(sheet(start).theyMayBan).toBe(
      'Orianna (Ternby) 0 of 15, then 10 of 15. League 13% of 80, then 13% of 80.',
    )
    expect(sheetText(sheet(start))).toContain('OUR COMFORT PICKS THAT SUMMIT TENDED TO BAN\nOrianna (Ternby)')
  })

  it('say nothing without the report, or when nobody of ours has them', () => {
    expect(sheet(start, null).theyMayBan).toBeNull()
    const none = structuredClone(exampleScout)
    none.teams.at(-1)!.bans = []
    expect(sheet(start, none).theyMayBan).toBeNull()
  })
})

describe('our planned picks', () => {
  const plan = { ...start, series: put(put(start.series, 0, 6, 'Orianna', 'mid'), 1, 7, 'Ahri', 'mid') }

  it('say which ones the opponent bans more than the league, with their game, and not twice', () => {
    const one = sheet(plan)
    expect(one.plannedBans).toEqual([
      'Orianna (Ternby, Game 1) 0 of 15, then 10 of 15. League 13% of 80, then 13% of 80.',
    ])
    expect(one.theyMayBan).toBeNull()
    expect(sheetText(one)).toContain('OUR PLANNED PICKS THAT SUMMIT TENDED TO BAN\nOrianna (Ternby, Game 1) 0 of 15')
  })

  it('say that nobody could check when the report did not come', () => {
    expect(sheet(plan, null).plannedBans).toEqual(['The bans of Summit could not be checked.'])
    expect(sheetText(sheet(plan, null))).toContain('The bans of Summit could not be checked.')
    // Without a planned pick there is nothing to check.
    expect(sheet(start, null).plannedBans).toEqual([])
  })
})

describe('the games to come', () => {
  const recent = { ...planner, lookAhead: { ...planner.lookAhead!, age: 12 } }
  const freshSheet = (plan: Plan) =>
    sheetOf({ plan, planner: recent, scout: exampleScout, lineups: lineupsOf(rosterOf(planner.teams, plan.crew, null), plan) })

  it('go next to the real number, with the last game used and the method', () => {
    const one = sheet(start)
    expect(one.teams[0]!.rows[2]!.cells.map(({ ahead }) => ahead)).toEqual([
      null,
      'about 5 left',
      'about 4 left',
      'about 3 left',
      'about 2 left',
    ])
    expect(one.ahead).toMatch(/^Last game used: Dec 11, 2029, 40 days before Jan 20, 2030\. .*off by 0\.80 comfort picks/)
    expect(sheetText(one)).toContain('G1 6 | G2 6 (about 5 left) | G3 6 (about 4 left)')
    expect(sheetText(one)).toContain('LOOK AHEAD\n')
    expect(sheetText(one)).toContain(`\n${one.ahead}\n`)
  })

  it('do not contradict the alerts, which say that they count only what is planned', () => {
    const one = sheet(start)
    // Ternby has 6 on record, and nothing planned takes one away.
    expect(one.alerts.some(({ who }) => who === 'Mid Ternby')).toBe(false)
    expect(one.outlook!.title).toBe('If one comfort pick is spent per game:')
    expect(one.outlook!.items).toContainEqual({
      side: 'us',
      who: 'Mid Ternby',
      text: 'about 4 by Game 3 and 2 by Game 5',
    })
    expect(new Set(one.outlook!.items.map(({ side }) => side))).toEqual(new Set(['us', 'them']))
    const text = sheetText(one)
    expect(text).toContain('ALERTS\nCounting only the picks and bans already planned')
    expect(text).toContain('LOOK AHEAD\nIf one comfort pick is spent per game:\n')
    expect(text).toContain('\n- Harbor Mid Ternby, about 4 by Game 3 and 2 by Game 5\n')
    expect(text.indexOf('ALERTS')).toBeLessThan(text.indexOf('LOOK AHEAD'))
  })

  it('leave to the alerts what is already low with the plan, and say only what is worse', () => {
    let series = put(start.series, 0, 6, 'Orianna', 'mid')
    series = put(series, 1, 7, 'Syndra', 'mid')
    const one = sheet({ ...start, series })
    expect(one.alerts.find(({ who }) => who === 'Mid Ternby')!.text).toBe('Low in Games 3 to 5 with 4 left.')
    expect(one.outlook!.items.find(({ who }) => who === 'Mid Ternby')!.text).toBe('about 2 by Game 5')
  })

  it('say nothing of a player whose record is too short for an alert', () => {
    const names = sheet(start).outlook!.items.map(({ who }) => who)
    expect(names.some((who) => who.includes('Quillon'))).toBe(false)
    const short = sheet(start).teams[1]!.rows[1]!
    expect(short.pool).toMatch(/only 9 games/)
    expect(names).not.toContain(`Jungle ${short.player}`)
  })

  it('say what the rule expects when the data is recent', () => {
    const { outlook } = freshSheet(start)
    expect(outlook!.title).toBe('If pros pick like in the last 100 games:')
    expect(outlook!.items[0]!.text).toMatch(/^usually \d by Game \d( and \d by Game \d)?$/)
  })

  it('with old data name no champion that goes before', () => {
    const one = sheet(start)
    expect(one.teams.flatMap(({ rows }) => rows.map(({ earlier }) => earlier)).every((said) => said === null)).toBe(true)
    expect(sheetText(one)).not.toMatch(/usually (gone|still|\d)/i)
  })

  it('with recent data have one line for each player', () => {
    const one = freshSheet(start)
    expect(one.teams[0]!.rows[2]!.earlier).toMatch(/^Usually gone earlier: \w+(, \w+)?$/)
    expect(one.teams[0]!.rows[2]!.cells[1]!.ahead).toMatch(/^usually \d left$/)
    // Nobody without a pool gets one.
    expect(one.teams[0]!.rows[0]!.earlier).toBeNull()
    expect(sheetText(one)).toContain('  Usually gone earlier: ')
  })

  it('are not there once everything is planned', () => {
    const planned = reduce({ past: [], present: start, future: [] }, { type: 'example' }).present
    const one = sheet(planned)
    expect(one.teams[0]!.rows[2]!.cells.every(({ ahead }) => ahead === null)).toBe(true)
    expect(one.outlook).toBeNull()
  })
})

describe('the copy as text', () => {
  const plan = { ...start, notes: 'Ban Vi first.\n<b>Not bold</b>' }

  it('says the same as the page', () => {
    const one = sheet(plan)
    const text = sheetText(one)
    for (const said of [one.title, one.detail, one.curve, one.terms, one.notes]) expect(text).toContain(said)
    for (const { rows } of one.teams) for (const { player, pool } of rows) expect(text).toContain(`${player}: ${pool}.`)
    for (const { title, sample } of one.tendencies!.items) expect(text).toContain(`- ${title} ${sample}`)
    expect(text).toContain('Match data provided by GRID.')
    expect(text).not.toMatch(/undefined|NaN|null/)
  })

  it('works before the report is here, and promises nothing', () => {
    const text = sheetText(sheet(plan, null))
    expect(text).toMatch(/^STAFF SHEET: Harbor against Summit\n/)
    expect(text).toContain('not a chance of winning')
    expect(text).not.toMatch(/\bwhy\b|will win|because/i)
  })
})
