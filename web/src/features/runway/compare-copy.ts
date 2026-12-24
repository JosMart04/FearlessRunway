import type { Broken, Completeness } from '../../engine/compare.ts'
import { hasList, recordOf } from '../../engine/runway.ts'
import type { Starter } from '../../engine/types.ts'
import { number, plural } from './copy.ts'

const nameOf = (plan: 'a' | 'b') => `Plan ${plan.toUpperCase()}`

/** "Plan A has 50 picks and 12 bans, Plan B 5 picks and no bans." Always there, even or not. */
export function placedCopy({ placed }: Completeness): string {
  const said = ({ pick, ban }: Completeness['placed']['a']) =>
    `${pick === 0 ? 'no picks' : plural(pick, 'pick')} and ${ban === 0 ? 'no bans' : plural(ban, 'ban')}`
  return `Plan A has ${said(placed.a)}, Plan B ${said(placed.b)}.`
}

/** Why the numbers cannot be read as one plan being better. Null when both are as complete. */
export function unevenCopy({ placed, uneven }: Completeness): { title: string; detail: string } | null {
  if (!uneven) return null
  if (uneven.by === 'games') {
    return {
      title: 'The two plans are not filled in the same games.',
      detail:
        'A pick takes options from every later game, so a plan that picks later shows more of them for longer.',
    }
  }
  const { by, fewer } = uneven
  const more = fewer === 'a' ? 'b' : 'a'
  const gap = placed[more][by] - placed[fewer][by]
  const what = `${number(gap)} ${by}${gap === 1 ? '' : 's'} fewer than ${nameOf(more)}`
  return {
    title: `${nameOf(fewer)} has ${what}.`,
    detail:
      by === 'pick'
        ? 'It keeps more options only because it is less complete. Fill both to the same point before comparing them.'
        : 'Each ban takes options from its own game, so part of the difference is only that.',
  }
}

/** "Plan B, Game 2: the ban of Vi no longer holds. Played in Game 1." */
export const brokenCopy = ({ plan, kind, game, championId, playedIn }: Broken, championName: (id: string) => string) =>
  `${nameOf(plan)}, Game ${game + 1}: the ${kind} of ${championName(championId)} no longer holds. Played in Game ${playedIn + 1}.`

/** Where the options of a player come from. Games in another role say nothing of this one. */
export function sourceCopy(starter: Starter): string {
  const record = recordOf(starter)
  if (record === 'known' || record === 'small-sample') return `from ${plural(starter.windowGames, 'game')}`
  if (hasList(starter)) return 'from your list'
  return starter.lights.length > 0 ? 'only to practice' : 'no list yet'
}
