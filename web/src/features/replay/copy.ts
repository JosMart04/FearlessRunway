import type { Coverage, Planner } from '../../data/planner.ts'
import type { FiveGames, Replay } from '../../data/replay.ts'
import type { CurveRange } from '../../engine/curve.ts'
import { TURNS, turnSide } from '../../engine/draft.ts'
import { isComfort, LAST_TURN, type Moment, type RecapTeam } from '../../engine/replay.ts'
import type { Runway } from '../../engine/runway.ts'
import { otherSide, type Side } from '../../engine/types.ts'
import { date, number, percent, plural } from '../../ui/format.ts'

const list = new Intl.ListFormat('en-US')

/** "Team Liquid against LYON". */
export const titleOf = ({ teams: [us, them] }: Replay) => `${us.name} against ${them.name}`

/** "LCS - Split 2 2026, Playoffs". */
export const eventOf = ({ event, stage }: Replay) => (stage ? `${event}, ${stage}` : event)

/** The planner as it would have been on the day of a series. */
export const plannerOf = (planner: Planner, replay: Replay): Planner => ({
  ...planner,
  // The roles where pros pick each champion are counted until today, and that was not known then.
  champions: planner.champions.map(({ id, name }) => ({ id, name })),
  // The games of the last 100 were not those, and what it says of the night before has its own place.
  lookAhead: undefined,
  referenceDate: replay.day,
  // The full list goes in the panel: here it would take two lines.
  leagues: replay.leagues.length > 2 ? [plural(replay.leagues.length, 'league')] : replay.leagues,
  curve: replay.curve,
  baselines: replay.baselines,
  teams: replay.teams,
})

const DAY = 24 * 60 * 60 * 1000

/**
 * The planner as it was the night before a series, for what Look ahead says. The curve and the medians of
 * that day can hold a game of the same morning, so they are not here.
 */
export function plannerOfNight(planner: Planner, replay: Replay): Planner {
  const { nightBefore } = replay
  const spent = new Map(nightBefore.champions.map(([id, picks, open]) => [id, [picks, open] as [number, number]]))
  const [, last] = nightBefore.days
  const day = plannerOf(planner, replay)
  return {
    ...day,
    champions: day.champions.map((champion) => ({ ...champion, spent: spent.get(champion.id) })),
    lookAhead: {
      ...nightBefore,
      age: (Date.parse(replay.day) - Date.parse(last)) / DAY,
      freshDays: planner.lookAhead!.freshDays,
      measured: null,
    },
    curve: [],
    baselines: Object.fromEntries(
      Object.entries(day.baselines).map(([role, one]) => [role, { ...one, medianLights: null }]),
    ) as Planner['baselines'],
  }
}

/** What has just happened, in a sentence. A pick says what the player had to choose from. */
export function momentCopy(
  replay: Replay,
  { game, turns }: Moment,
  viewOf: (side: Side, championId: string) => Runway,
  championName: (id: string) => string,
): string {
  if (turns === 0) return `Game ${game + 1} starts.`
  const { firstPick, turns: played } = replay.games[game]!
  const slot = turns - 1
  const side = turnSide(slot, firstPick)
  const [championId] = played[slot]!
  const name = championName(championId)
  if (TURNS[slot]!.kind === 'ban') return `${replay.teams[side === 'us' ? 0 : 1].name} bans ${name}.`
  const view = viewOf(side, championId)
  const kind = isComfort(view) ? 'a comfort pick' : 'not a comfort pick'
  return `${view.starter.player} picks ${name}, ${kind}. ${leftCopy(view.options)}`
}

const leftCopy = (options: number) =>
  options === 0 ? 'None was left to choose from.' : `${options} ${options === 1 ? 'was' : 'were'} left to choose from.`

/** Where a practice copy starts, and what really happened there. */
export function branchCopy(
  replay: Replay,
  { game, slot }: { game: number; slot: number },
  championName: (id: string) => string,
): string {
  const [championId, role] = replay.games[game]!.turns[slot]!
  const side = turnSide(slot, replay.games[game]!.firstPick)
  const team = replay.teams[side === 'us' ? 0 : 1]
  const player = team.starters.find((starter) => starter.role === role)!.player
  return `Game ${game + 1} of ${titleOf(replay)}, ${date(replay.day)}, just before ${player} picked ${championName(championId)}.`
}

/** Comfort picks over every pick on record before a day: the league next to a count of five. */
export function leagueSoFar(curve: readonly CurveRange[]): string {
  const comfort = curve.reduce((sum, range) => sum + range.comfort, 0)
  const picks = curve.reduce((sum, range) => sum + range.picks, 0)
  return `${percent(comfort / picks)} of ${number(picks)}`
}

/** How the count of both teams went. It says nothing about why, or about who won. */
export function recapCopy(replay: Replay, [us, them]: readonly RecapTeam[]) {
  const last = replay.games.length - 1
  const both = (game: number) => us!.comfort[game]! + them!.comfort[game]!
  const [first, end] = [both(0), both(last)]
  const title =
    first === end
      ? `${first} of 10 comfort picks in Game 1, and ${end} in Game ${last + 1}.`
      : `From ${first} of 10 comfort picks in Game 1 to ${end} of 10 in Game ${last + 1}.`
  return {
    title,
    detail:
      'Teams win without comfort picks and lose with them. These are counts, not the reason of a result.',
  }
}

/** "LYON won 3 of 5 games." */
export function winnerCopy({ games, teams }: Replay): string {
  const wins = (side: Side) => games.filter(({ winner }) => winner === side).length
  const side: Side = wins('us') > wins('them') ? 'us' : 'them'
  const [won, lost] = [wins(side), wins(otherSide(side))]
  return `${teams[side === 'us' ? 0 : 1].name} won the series ${won}-${lost}.`
}

/**
 * What the reference of the five-game series is made of. They are not every series that reached Game 5: only the ones
 * with somebody who had enough games before. It is the only number of the screen that
 * uses games of after that day, and it can hold the very series on the screen: it says both. The days of
 * the data are the ones that the foot of every screen says.
 */
export function referenceCopy(
  replay: Replay,
  { series, picks, minimumGames }: FiveGames,
  { days: [first, last] }: Coverage,
): string {
  const itself = replay.inFiveGames
    ? 'This series is one of them.'
    : replay.games.length < 5
      ? 'This series is not one of them: it did not reach Game 5.'
      : `This series is not one of them: nobody who played all five games had ${minimumGames} or more games before.`
  return `${series} series that reached Game 5 and had players with ${minimumGames} or more games before: ${number(picks)} picks in each game. It uses all the data, ${date(first)} to ${date(last)}, not only what was known on ${date(replay.day)}. ${itself}`
}

export const leaguesCopy = ({ leagues }: Replay) => list.format(leagues)

/** Every pick that has been made in a game: its turn, and whether it was a comfort pick. */
export function comfortBySlot(replay: Replay, { game, turns }: Moment, views: Runway[]) {
  const comfort = new Map(views.map((view) => [view.picked, isComfort(view)]))
  return new Map(
    replay.games[game]!.turns.slice(0, Math.min(turns, LAST_TURN)).flatMap(([championId, role], slot) =>
      role === null ? [] : [[slot, comfort.get(championId) ?? false] as const],
    ),
  )
}
