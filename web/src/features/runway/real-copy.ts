import type { Replay } from '../../data/replay.ts'
import {
  agreement,
  comesFrom,
  hasBans,
  onlyTheyBan,
  pickerOf,
  seriesOfOpponent,
  type Lost,
  type Origin,
  type RealSeries,
} from '../../engine/real-opponent.ts'
import { starterOf } from '../../engine/runway.ts'
import type { Series } from '../../engine/series.ts'
import { ROLES, type Lineups, type Role, type Side } from '../../engine/types.ts'
import { date, dayOf, number, ROLE_NAMES } from '../../ui/format.ts'
import { exampleCopy, type HeadlineCopy } from './copy.ts'
import { exampleState, type Plan } from './plan.ts'

/** What a plan with the real picks and bans of an opponent says of them. Every name, day and number is counted. */

const list = new Intl.ListFormat('en-US')

/** The real series that the app has, asked for once its lights are on. */
export type KnownReplays =
  | { kind: 'waiting' }
  | { kind: 'ready'; series: readonly Replay[] }
  | { kind: 'failed'; retry: () => void }

type ExamplePlan = Pick<Plan, 'teams' | 'series' | 'example'>

/**
 * Where the opponent of a plan comes from. Only the example fills in what an opponent did, and what the rule invents
 * has no bans: one with bans of theirs comes from a real series, even while nobody can look at which.
 */
export function originOf({ teams, series, example }: ExamplePlan, replays: KnownReplays): Origin {
  if (!example) return null
  if (replays.kind !== 'ready') return hasBans(series, 'them') ? 'unknown' : null
  const real = seriesOfOpponent(replays.series, teams)
  return real && comesFrom(series, real) ? real : null
}

/** Who makes a pick, by name. Said of the role when it was somebody else, or when nobody can tell. */
export type NameOfPick = (game: number, side: Side, role: Role) => string

/** "LYON's Top". */
export const roleOf = (lineups: Lineups, side: Side, role: Role) => `${lineups[side].name}'s ${ROLE_NAMES[role]}`

/** The names of the picks of a plan. Every sentence, box and disc asks here. */
export const picksOf =
  (origin: Origin, series: Series, lineups: Lineups): NameOfPick =>
  (game, side, role) =>
    pickerOf(origin, series, lineups, { game, side, role }).player ?? roleOf(lineups, side, role)

/** "with Dhokla as Top and Isles as Support": who played then and is not there now. Empty when they are the same. */
function othersCopy({ players }: RealSeries, lineups: Lineups): string {
  const others = ROLES.filter((role) => {
    const { id } = players[role]
    return id === null || id !== starterOf(lineups, 'them', role).playerId
  })
  if (others.length === 0) return ''
  return `, with ${list.format(others.map((role) => `${players[role].name} as ${ROLE_NAMES[role]}`))}`
}

export interface NoticeCopy extends HeadlineCopy {
  /** Two sentences that never fold, for where there is no room for the rest. */
  short?: string
  /** In a line of its own. */
  more?: string
  /** Nobody knows yet: only the title can be said, and the rest keeps its place. */
  isWaiting?: boolean
}

interface NoticeSource {
  plan: ExamplePlan
  lineups: Lineups
  replays: KnownReplays
  /** The teams and the series are made up. */
  invented: boolean
}

/** What an example says of itself, over the runways. Null when the plan is not one. */
export function noticeCopy({ plan, lineups, replays, invented }: NoticeSource): NoticeCopy | null {
  const state = exampleState(plan)
  if (state === 'none') return null
  const origin = originOf(plan, replays)
  if (origin === null) return exampleCopy(state)
  const title = state === 'original' ? 'Example series.' : 'Edited example.'
  if (origin === 'unknown') {
    if (replays.kind === 'waiting') return { title, detail: '', isWaiting: true }
    return {
      title,
      detail:
        state === 'original'
          ? 'The real series behind it could not be loaded.'
          : 'The file with the real series could not be loaded, so where it started is not known.',
    }
  }
  const { us, them } = lineups
  const what = invented
    ? `${them.name}'s picks and bans in an invented series of ${date(origin.day)}`
    : `${them.name}'s real picks and bans of ${date(origin.day)}`
  // With a ban of ours it is not what the rule leaves, whatever somebody wrote in a file or a link.
  if (state === 'edited' || !onlyTheyBan(plan.series)) {
    return {
      title: 'Edited example.',
      detail: `It started from ${what} and was edited. Not a prediction or a recommendation.`,
    }
  }
  const { same, total } = agreement(plan.series, origin)
  return {
    title: `${what}: ${number(same)} of ${number(total)} still fit.`,
    detail: `Here ${us.name} bans nothing, and each player with a record takes their most-played comfort pick still open, from the pools they have now. ${them.name} could have drafted differently. Not a prediction or a recommendation.`,
    more: `It played ${origin.against} that day${othersCopy(origin, lineups)}.`,
    short: `${us.name} bans nothing here. Its picks follow one rule, from the pools of now.`,
  }
}

/** "As played, May 24", of a game where nobody has changed who picked first. Null when it is not so. */
export function asPlayedCopy(origin: Origin, { games }: Series, game: number): string | null {
  if (origin === null || origin === 'unknown') return null
  const { firstPick, firstPickAssumed } = games[game]!
  return !firstPickAssumed && origin.games[game]?.firstPick === firstPick ? `As played, ${dayOf(origin.day)}` : null
}

/**
 * Why the opponent does not do in a turn what it did: "LYON banned Seraphine here. CoreJJ plays it in Game 2 of this
 * plan." With the plan that is on the screen, whoever has the champion now.
 */
export function lostCopy(
  { kind, championId, taken }: Lost,
  { game, slot }: { game: number; slot: number },
  lineups: Lineups,
  nameOf: (id: string) => string,
  who: NameOfPick,
): string {
  const did = `${lineups.them.name} ${kind === 'ban' ? 'banned' : 'picked'} ${nameOf(championId)} here.`
  if (taken.kind === 'ban') return `${did} ${lineups[taken.side].name} bans it in this game.`
  const by = who(taken.game, taken.side, taken.role!)
  if (taken.game < game) return `${did} ${by} plays it in Game ${taken.game + 1} of this plan.`
  return `${did} ${by} picks it ${taken.slot < slot ? 'earlier' : 'later'} in this game.`
}

/** While the file is on its way, and when what it was for is not there any more. */
export const LOADING_COPY = 'Loading the series…'
export const CANCELLED_COPY = 'The plan changed while the series was loading, so nothing was loaded.'
/** Over the runways, and not where the draft speaks: there it would lose a line, and it has to stay in view. */
export const FAILED_COPY: NoticeCopy = {
  title: 'Example series.',
  detail:
    'The file with the real series could not be loaded, so this is the example filled by one rule. Not a prediction or a recommendation.',
}
