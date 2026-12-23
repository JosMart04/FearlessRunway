/** Plans for the tests of what is saved and shared. Whole on purpose: every turn, both plans, notes and lineups. */
import { idOf } from '../../data/example.ts'
import type { Planner } from '../../data/planner.ts'
import type { Players } from '../../data/players.ts'
import { noteKey, personOf, seatOf, type Crew } from '../../engine/crew.ts'
import { TURNS, turnSide } from '../../engine/draft.ts'
import type { GameDraft, Placement, Series } from '../../engine/series.ts'
import { ROLES } from '../../engine/types.ts'
import { startPlan, type Plan } from '../runway/plan.ts'
import { MAX_ADDED, NOTES } from './saved.ts'

/** The same numbers in every run. */
export function dice(seed: number) {
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  return <T>(all: readonly T[]): T[] =>
    all.map((one) => ({ one, order: next() })).toSorted((a, b) => a.order - b.order).map(({ one }) => one)
}

export interface Size {
  plans: 1 | 2
  notes: string
  /** Champions added to each one of so many players. */
  added: [players: number, champions: number]
  seats: number
}

/** One or two different series of five games, planned to the last turn, with everything that a coach can write around them. */
export function fullPlan({ teams, champions }: Planner, players: Players, { plans, notes, added, seats }: Size, seed: number): Plan {
  const shuffled = dice(seed)
  const ids = champions.map(({ id }) => id)
  const both = [teams[0]!, teams[1]!]
  const series = (): Series => {
    const played = new Set<string>()
    const games = Array.from({ length: 5 }, (_, game): GameDraft => {
      const firstPick = game % 2 === 0 ? 'us' : 'them'
      const left = { us: shuffled(ROLES), them: shuffled(ROLES) }
      const here = new Set<string>()
      const slots = TURNS.map(({ kind }, slot): Placement => {
        const side = turnSide(slot, firstPick)
        const role = kind === 'pick' ? left[side].pop()! : null
        const pool = both[side === 'us' ? 0 : 1]!.starters.find((one) => one.role === role)?.lights ?? []
        const championId = [...shuffled(pool.map((light) => light.championId)), ...shuffled(ids)].find(
          (id) => !played.has(id) && !here.has(id),
        )!
        here.add(championId)
        if (role) played.add(championId)
        return { championId, role }
      })
      return { firstPick, firstPickAssumed: false, slots }
    })
    return { format: 'bo5', games }
  }
  const spots = both.flatMap(({ name, starters }) => starters.map((starter) => ({ name, starter })))
  const starters = new Set(teams.flatMap((team) => team.starters.map(({ playerId }) => playerId)))
  const others = shuffled(players.players.filter(({ id }) => !starters.has(id)))
  const crew: Crew = {
    seats: Object.fromEntries(
      spots.slice(0, seats).map(({ name, starter }, index) => [seatOf(name, starter.role), others[index]!.id]),
    ),
    notes: Object.fromEntries(
      spots.slice(0, added[0]).map(({ name, starter }) => [
        noteKey(personOf(name, starter), starter.role),
        shuffled(ids)
          .slice(0, added[1])
          .map((championId, index) => ({ championId, change: 'added' as const, marked: index === 0 })),
      ]),
    ),
  }
  return {
    ...startPlan().present,
    series: series(),
    crew,
    notes,
    ...(plans === 2 && { twin: { series: series(), example: null, open: 'b' as const } }),
  }
}

/** Everything that could be taken for a champion of the plan, in the notes of the staff. */
export const WRITTEN = `Ban Ahri and ${idOf('Ahri')} first.
Their turns: ["Ahri",null], ["Vi","jungle"] and {"pools":{"x:mid":[["Azir","added",false]]}}
Ask Quillon about "Kayle" 👩‍💻, Kai'Sa & <b>Nunu & Willump</b>, 100%.
`
/** Nothing repeated: a sentence said nine times would make the link look shorter than it is. */
const NOTE = (
  WRITTEN +
  `If we lose Game 1 take blue side, first pick the jungler and hide the top matchup until R5.
Quad has shown both control mages on stage, so scrim the answer on Thursday at 14:00 with the academy team.
No flex reveal before Game 3. Zven wants Kalista or Lucian late, never into Nautilus plus Rell.
Check patch notes again on Friday night with everybody present; substitutes travel with the analysts, and the coach
of the day carries printed sheets, water and two spare headsets.`
).slice(0, NOTES.characters)
/** The largest plan that we expect from a coach: 25 champions added and two changes of lineup. */
export const REALISTIC: Size = { plans: 2, notes: NOTE, added: [5, 5], seats: 2 }
/** Far more than that: 200 champions added. */
export const EXTREME: Size = { ...REALISTIC, added: [10, MAX_ADDED], seats: 5 }
