/** What a plan with a real series says of it: every name, count and day, on the invented teams and on the real ones. */
import { describe, expect, it } from 'vitest'
import { exampleReplays } from '../../data/example-replay.ts'
import { examplePlanner, idOf } from '../../data/example.ts'
import { chanceAt } from '../../engine/curve.ts'
import { applyNotes, starterFrom } from '../../engine/crew.ts'
import { slotsOf, TURNS } from '../../engine/draft.ts'
import { resetGame, setFirstPick, setFormat } from '../../engine/editing.ts'
import { exampleSeries } from '../../engine/example.ts'
import { headline } from '../../engine/headline.ts'
import { practiceOf } from '../../engine/practice.ts'
import { HAS_REAL_DATA, realData } from '../../engine/real-data.ts'
import { lostTurn, seriesToLoad } from '../../engine/real-opponent.ts'
import { recordOf, runway } from '../../engine/runway.ts'
import { place, type Series } from '../../engine/series.ts'
import { squeezeOf } from '../../engine/squeeze.ts'
import { ROLES, type Lineups } from '../../engine/types.ts'
import { crewCopy, recordCopy } from '../crew/copy.ts'
import { sheetOf, sheetText } from '../flightplan/sheet.ts'
import { playerCopy } from '../ghost/copy.ts'
import { pickerList } from '../scout/copy.ts'
import { countedCopy, headlineCopy, optionsCopy, recordNote, unknownCopy } from './copy.ts'
import { startPlan, type Plan } from './plan.ts'
import { noneCopy, openCopy, ownNote, rivalUnknownCopy, whyNotCopy } from './practice-copy.ts'
import { asPlayedCopy, lostCopy, noticeCopy, originOf, picksOf, type KnownReplays } from './real-copy.ts'

const [harbor, summit] = examplePlanner.teams
const lineups: Lineups = { us: summit!, them: harbor! }
const replays: KnownReplays = { kind: 'ready', series: exampleReplays.series }
const waiting: KnownReplays = { kind: 'waiting' }
const failed: KnownReplays = { kind: 'failed', retry: () => {} }
const teams = { us: 1, them: 0 }
const real = seriesToLoad(exampleReplays.series, teams, lineups)!
const filled = exampleSeries(lineups, 'bo5', real)
const planOf = (series: Series, example: Series | null = series): Plan => ({ ...startPlan().present, teams, series, example })
const say = (plan: Plan, known: KnownReplays = replays, invented = false) => noticeCopy({ plan, lineups, replays: known, invented })
const name = (id: string) => examplePlanner.champions.find((one) => one.id === id)!.name

describe('the notice of an example', () => {
  it('counts what still fits, and names who played that day and is not there now', () => {
    expect(say(planOf(filled))).toEqual({
      title: "Harbor's real picks and bans of Oct 6, 2029: 33 of 40 still fit.",
      detail:
        'Here Summit bans nothing, and each player with a record takes their most-played comfort pick still open, from the pools they have now. Harbor could have drafted differently. Not a prediction or a recommendation.',
      more: 'It played Lantern that day, with Aldwin as Top and Sorrel as Support.',
      short: 'Summit bans nothing here. Its picks follow one rule, from the pools of now.',
    })
    expect(say(planOf(filled), replays, true)!.title).toBe(
      "Harbor's picks and bans in an invented series of Oct 6, 2029: 33 of 40 still fit.",
    )
    const three = exampleSeries(lineups, 'bo3', real)
    expect(say(planOf(three))!.title).toMatch(/: 25 of 30 still fit\.$/)
  })

  it('is an edited one with any change, and with a ban of ours whatever is written in it', () => {
    const edited = {
      title: 'Edited example.',
      detail: "It started from Harbor's real picks and bans of Oct 6, 2029 and was edited. Not a prediction or a recommendation.",
    }
    expect(say(planOf(resetGame(filled, 0), filled))).toEqual(edited)
    expect(say(planOf(setFormat(filled, 'bo3'), filled))).toEqual(edited)
    const slot = slotsOf('ban', 'us', filled.games[0]!.firstPick)[0]!
    const banned = place(filled, 0, slot, { championId: idOf('Braum'), role: null })
    expect(banned.ok && say(planOf(banned.series))).toEqual(edited)
  })

  it('keeps the words of always for what the rule invents, whatever happens with the file', () => {
    const invented = planOf(exampleSeries(lineups))
    for (const known of [replays, waiting, failed]) {
      expect(say(invented, known)).toEqual({
        title: 'Example series.',
        detail: 'Filled by one rule: each player takes their most-played comfort champion still free. Not a prediction or a recommendation.',
      })
    }
    expect(say(planOf(filled, null))).toBeNull()
  })

  it('says nothing that nobody can check while the file is not here', () => {
    expect(say(planOf(filled), waiting)).toEqual({ title: 'Example series.', detail: '', isWaiting: true })
    expect(say(planOf(filled), failed)!.detail).toBe('The real series behind it could not be loaded.')
    // One of the rule, with a ban of theirs that the coach added, looks the same: it never says that it was real.
    const slot = slotsOf('ban', 'them', 'us')[0]!
    const banned = place(exampleSeries(lineups), 0, slot, { championId: idOf('Braum'), role: null })
    if (!banned.ok) throw new Error(banned.reason)
    expect(say(planOf(banned.series, filled), failed)).toEqual({
      title: 'Edited example.',
      detail: 'The file with the real series could not be loaded, so where it started is not known.',
    })
    expect(say(planOf(banned.series, filled))!.detail).toBe(
      'It started as the example series and was edited. Not a prediction or a recommendation.',
    )
  })
})

describe('a game of it', () => {
  it('says as played only where nobody has changed who picked first', () => {
    expect([0, 1, 2, 3, 4].map((game) => asPlayedCopy(real, filled, game))).toEqual([
      ...Array(4).fill('As played, Oct 6'),
      null,
    ])
    const other = filled.games[1]!.firstPick === 'us' ? 'them' : 'us'
    const changed = setFirstPick(filled, 1, other)
    expect(asPlayedCopy(real, changed, 1)).toBeNull()
    expect(asPlayedCopy(real, setFirstPick(changed, 1, filled.games[1]!.firstPick), 1)).toBe('As played, Oct 6')
    expect(asPlayedCopy(real, resetGame(filled, 0), 0)).toBe('As played, Oct 6')
  })

  it('explains each empty turn with whoever has that champion now', () => {
    const who = picksOf(real, filled, lineups)
    const why = (game: number, slot: number, series = filled) => {
      const lost = lostTurn(real, series, game, slot)
      return lost && lostCopy(lost, { game, slot }, lineups, name, who)
    }
    expect(why(1, 3)).toBe("Harbor banned K'Sante here. Basaltine plays it in Game 1 of this plan.")
    expect(why(1, 7)).toBe('Harbor picked Sejuani here. Reedmoor picks it earlier in this game.')
    expect(why(1, 11)).toBe('Harbor picked Azir here. Vespery plays it in Game 1 of this plan.')
    expect(why(4, 3)).toBeNull()
    // Emptied by the coach, and then taken by us in a later turn, or by a ban of ours.
    const slot = filled.games[0]!.slots.findIndex((placed) => placed?.championId === idOf('Vi'))
    const without = { ...filled, games: filled.games.with(0, { ...filled.games[0]!, slots: filled.games[0]!.slots.with(slot, null) }) }
    const last = slotsOf('pick', 'us', without.games[0]!.firstPick).at(-1)!
    const later = place({ ...without, games: without.games.with(0, { ...without.games[0]!, slots: without.games[0]!.slots.with(last, null) }) }, 0, last, {
      championId: idOf('Vi'),
      role: 'support',
    })
    expect(later.ok && why(0, slot, later.series)).toBe('Harbor picked Vi here. Otterby picks it later in this game.')
    const ban = slotsOf('ban', 'us', without.games[0]!.firstPick)[0]!
    const banned = place(without, 0, ban, { championId: idOf('Vi'), role: null })
    expect(banned.ok && why(0, slot, banned.series)).toBe('Harbor picked Vi here. Summit bans it in this game.')
  })

  it('names the role, and nobody, while the file is not here', () => {
    const origin = originOf(planOf(filled), waiting)
    expect(origin).toBe('unknown')
    expect(picksOf(origin, filled, lineups)(0, 'them', 'mid')).toBe("Harbor's Mid")
    expect(picksOf(real, filled, lineups)(0, 'them', 'mid')).toBe('Ternby')
    expect(picksOf(real, filled, lineups)(0, 'them', 'top')).toBe("Harbor's Top")
    // A plan that did not start from an example is only of the coach.
    expect(originOf(planOf(filled, null), waiting)).toBeNull()
  })
})

describe('the tense', () => {
  const chance = (options: number) => chanceAt(examplePlanner.curve, options)
  const both: Lineups = { us: harbor!, them: summit! }
  const series = exampleSeries(both)

  it('is now in a plan, and past in a replay', () => {
    const first = headline(series, both)
    expect(headlineCopy(first, both, examplePlanner, chance).detail).toMatch(/^Ternby has 2 comfort picks to choose from\. With 2 left/)
    expect(headlineCopy(first, both, examplePlanner, chance, { nameBoth: true }).detail).toMatch(/^Ternby had 2 comfort picks to choose from\./)
    const mid = harbor!.starters[2]!
    const view = runway(series, 3, 'us', mid)
    expect(optionsCopy(view, 3, name, { past: false })).toBe('Ternby has 2 comfort picks to choose from when picking Sylas. Later turns take 1 more: none are left now.')
    expect(optionsCopy(view, 3, name)).toMatch(/^Ternby had 2 comfort picks/)
  })

  it('tells the pool of one player from the pick of another', () => {
    const top = runway(filled, 0, 'them', { ...harbor!.starters[2]!, role: 'top' })
    expect(optionsCopy(top, 0, name, { past: false, picker: "Harbor's Top" })).toMatch(
      /^Ternby has \d comfort picks to choose from when Harbor's Top picks Renekton, which is not one of them\. /,
    )
    const empty = runway(filled, 0, 'them', harbor!.starters[0]!)
    expect(optionsCopy(empty, 0, name, { past: false, picker: "Harbor's Top" })).toBe("Harbor's Top picks Renekton.")
  })
})

describe.skipIf(!HAS_REAL_DATA)('with the match data', () => {
  const data = HAS_REAL_DATA ? realData() : null!
  const known = (): KnownReplays => ({ kind: 'ready', series: data.replays })

  it('says the final words of Cloud9 against LYON', () => {
    const both = data.lineupsOf('Cloud9', 'LYON')
    const at = data.teamsOf('Cloud9', 'LYON')
    const origin = seriesToLoad(data.replays, at, both)!
    const series = exampleSeries(both, 'bo5', origin)
    const plan = { ...startPlan().present, teams: at, series, example: series }
    expect(noticeCopy({ plan, lineups: both, replays: known(), invented: false })).toEqual({
      title: "LYON's real picks and bans of May 24, 2026: 42 of 50 still fit.",
      detail:
        'Here Cloud9 bans nothing, and each player with a record takes their most-played comfort pick still open, from the pools they have now. LYON could have drafted differently. Not a prediction or a recommendation.',
      more: 'It played Team Liquid that day, with Dhokla as Top and Isles as Support.',
      short: 'Cloud9 bans nothing here. Its picks follow one rule, from the pools of now.',
    })
    const who = picksOf(origin, series, both)
    const why = series.games.flatMap((_, game) =>
      TURNS.flatMap((__, slot) => {
        const lost = lostTurn(origin, series, game, slot)
        return lost ? [`${game + 1}: ${lostCopy(lost, { game, slot }, both, data.nameOf, who)}`] : []
      }),
    )
    expect(why).toEqual([
      '2: LYON picked Sejuani here. Blaber picks it earlier in this game.',
      '3: LYON banned Seraphine here. CoreJJ plays it in Game 2 of this plan.',
      '3: LYON banned Xayah here. Yeon plays it in Game 1 of this plan.',
      '4: LYON banned Seraphine here. CoreJJ plays it in Game 2 of this plan.',
      '4: LYON banned Neeko here. CoreJJ plays it in Game 3 of this plan.',
      '5: LYON banned Seraphine here. CoreJJ plays it in Game 2 of this plan.',
      '5: LYON banned Neeko here. CoreJJ plays it in Game 3 of this plan.',
      '5: LYON picked Poppy here. Blaber plays it in Game 4 of this plan.',
    ])
    expect(headlineCopy(headline(series, both), both, data.planner, (left) => chanceAt(data.planner.curve, left))).toEqual({
      title: 'Mid is almost out of runway in Game 4.',
      detail: 'Loki has 2 comfort picks to choose from. With 2 left, pros picked a comfort champion 49% of the time (845 picks).',
    })
    expect(countedCopy(runway(series, 0, 'us', both.us.starters[2]!), data.planner, true)).toBe(
      'The pool: 7 comfort picks from 32 games in this data in the last 365 days, the last on Oct 3, 2026.',
    )
  })

  it('says of no pick that it is of somebody who was not there, in any text of the ten matchups', () => {
    let texts = 0
    for (const us of data.planner.teams) {
      for (const them of data.planner.teams) {
        if (us === them) continue
        const both: Lineups = { us, them }
        const at = data.teamsOf(us.name, them.name)
        const origin = seriesToLoad(data.replays, at, both)
        if (!origin) continue
        const series = exampleSeries(both, 'bo5', origin)
        const plan = { ...startPlan().present, teams: at, series, example: series }
        const who = picksOf(origin, series, both)
        const said: string[] = [
          sheetText(sheetOf({ plan, lineups: both, planner: data.planner, scout: null, replays: known() })),
          // Nobody was there but somebody else: the names of the ones who do not play for that team any more.
          ...series.games.flatMap((_, game) => [
            pickerList(squeezeOf(series, both, game, data.planner.curve).decided, (role) => who(game, 'them', role)),
            ...ROLES.map((role) => {
              const view = runway(series, game, 'them', them.starters.find((one) => one.role === role)!)
              return optionsCopy(view, game, data.nameOf, { past: false, picker: who(game, 'them', role) })
            }),
          ]),
        ]
        for (const role of ROLES) {
          const list = practiceOf({ series, lineups: both, champions: data.planner.champions, side: 'us', role })!
          said.push(...[...list.shown, ...list.more].map((one) => openCopy(one, 5, both, who)))
          if (list.whyNot) said.push(whyNotCopy(list.whyNot, data.nameOf(list.whyNot.championId), list.total, role, both, who).text)
        }
        const gone = them.starters.filter(({ role, playerId }) => origin.players[role].id !== playerId)
        expect(gone).toHaveLength(2)
        for (const { player } of gone) {
          for (const text of said) {
            expect(text).not.toMatch(new RegExp(`${player} (picks|picked|plays|bans|has already picked)|when picking.*${player}`))
            texts++
          }
        }
        // On paper the picks are under the player of the row: the row says whose they are.
        const paper = sheetOf({ plan, lineups: both, planner: data.planner, scout: null, replays: known() })
        const rows = paper.teams.find(({ side }) => side === 'them')!.rows
        for (const { role, thatDay } of rows) {
          const other = gone.some((one) => one.role === role)
          expect(thatDay).toBe(other ? `picks by ${origin.players[role].name} on May 24` : null)
        }
      }
    }
    expect(texts).toBeGreaterThan(1500)
  })

  it('counts nobody as somebody who did not play: every period and absence of the 40 is "in this data"', () => {
    const { planner } = data
    const own = { games: {}, isWhole: false }
    let said = 0
    for (const { name: team, starters } of planner.teams) {
      for (const one of starters) {
        const view = runway(exampleSeries(data.lineupsOf(team === 'LYON' ? 'Cloud9' : 'LYON', team)), 0, 'them', one)
        const record = recordOf(one)
        const texts = [
          recordNote(record, one, planner.coverage),
          rivalUnknownCopy(one, team),
          record === 'known' ? null : unknownCopy([view]),
          one.windowGames > 0 ? countedCopy(view, planner, true) : null,
          one.player && recordCopy(one, planner.coverage),
          one.player && noneCopy(one, own.isWhole),
          one.player && playerCopy(one, 'nobody', {}),
          record === 'known' ? null : crewCopy([one], planner.coverage).detail,
        ].filter((text) => typeof text === 'string')
        for (const text of texts) {
          expect(text, `${team} ${one.player}`).not.toMatch(/last year|over a year ago|none since|unused|has not played/)
          // What says that there are none, or counts them in a period, says where.
          for (const sentence of text.split(/(?<=\.) /)) {
            if (!/\b(no|none|fewer than|only|not enough)\b.*games?|365 days/i.test(sentence)) continue
            if (/^Enough is|in its role|in their role/.test(sentence)) continue
            expect(sentence, `${team} ${one.player}`).toMatch(/(in|of) this data|^\d+ in the last 365 days/)
            said++
          }
        }
      }
    }
    expect(said).toBeGreaterThan(80)
    expect(ownNote(starterFrom(playerOf(), 'mid'), false)).toBe('Games of Nobody from before the last 365 days are not in this app.')
  })

  /** Somebody that the coach brings in. */
  const playerOf = () => ({
    id: 'x', name: 'Nobody', role: 'mid' as const, team: 0, recordedGames: 20, windowGames: 20, lastPlayed: '2026-05-01', champions: [],
  })

  it('has no word that is not there, whatever the coach writes', () => {
    const both = data.lineupsOf('Cloud9', 'LYON')
    const mid = both.us.starters[2]!
    const series = exampleSeries(both, 'bo5', seriesToLoad(data.replays, data.teamsOf('Cloud9', 'LYON'), both))
    const azir = data.idOf('Azir')
    const added = applyNotes(mid as never, [{ championId: azir, change: 'added', marked: false }])
    const us = { ...both.us, starters: both.us.starters.with(2, added) }
    const first = headline(series, { ...both, us })
    expect(headlineCopy(first, both, data.planner, (left) => chanceAt(data.planner.curve, left))).toEqual({
      title: 'Mid is almost out of runway in Game 5.',
      detail: 'Loki has 2 champions to choose from: 1 comfort pick and 1 that you added.',
    })
  })
})
