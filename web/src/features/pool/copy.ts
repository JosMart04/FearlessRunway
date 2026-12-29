import { hasGames, NO_GAMES_COPY } from '../../engine/champions.ts'
import { changesOf, type Crew } from '../../engine/crew.ts'
import type { Series } from '../../engine/series.ts'
import type { Light, Starter } from '../../engine/types.ts'
import { countPlaced } from '../../engine/editing.ts'
import { plural, ROLE_NAMES } from '../../ui/format.ts'
import type { Plan } from '../runway/plan.ts'
import { MAX_ADDED, NOTES, type Problem } from '../session/saved.ts'

const list = new Intl.ListFormat('en-US')

export const nameOfStarter = ({ player, role }: Starter) => player ?? `the open ${ROLE_NAMES[role]} spot`

/** What the record holds for a champion, next to its light. */
export const gamesCopy = ({ championId, games, practice }: Light) =>
  games !== null
    ? plural(games, 'game')
    : practice
      ? 'To practice, added by you'
      : hasGames(championId)
        ? 'Added by you'
        : `Added by you, ${NO_GAMES_COPY}`

/** Why a champion was not added. Null when it can be. */
export function cannotAdd(starter: Starter, championId: string, name: string): string | null {
  const light = starter.lights.find((one) => one.championId === championId)
  const player = nameOfStarter(starter)
  // Writing one that was to practice says that the player can take it now. It was already counted.
  if (light?.practice) return null
  if (light) {
    return light.games === null
      ? `${name} is already on your list.`
      : `${name} is already a comfort pick of ${player}: ${plural(light.games, 'game')}.`
  }
  const back = starter.removed?.some((one) => one.championId === championId)
  return back ? null : fullCopy(starter)
}

/** Why nothing more can be added to this player. Null while it can. It counts what is written, as the file does. */
export function fullCopy(starter: Starter): string | null {
  const { addedNotes = 0 } = starter
  if (addedNotes < MAX_ADDED) return null
  const onRecord = addedNotes - starter.lights.filter((one) => one.added).length
  const most = `${MAX_ADDED} champions is the most you can add to one player.`
  if (onRecord === 0) return most
  return `${most} ${onRecord} of yours ${onRecord === 1 ? 'is in this data now, and still counts' : 'are in this data now, and still count'}.`
}

/** What you wrote about this player, in numbers. Null when it is nothing. */
export function changesCopy({ lights, removed = [] }: Starter): string | null {
  const added = lights.filter((light) => light.added && !light.practice).length
  const practice = lights.filter((light) => light.practice).length
  const marked = lights.filter((light) => light.marked).length
  const parts = [
    added > 0 && `${added} added`,
    practice > 0 && `${practice} to practice`,
    removed.length > 0 && `${removed.length} removed`,
    marked > 0 && `${marked} highlighted`,
  ].filter((part) => part !== false)
  return parts.length > 0 ? list.format(parts) : null
}

/** Everything of the coach in one line, or null when there is nothing. */
export function workCopy(
  crew: Crew,
  series: Series,
  matchup: string | null,
  { twin, notes }: Pick<Plan, 'twin' | 'notes'> = {},
  /** Empty for what somebody else wrote. */
  whose: 'your ' | '' = 'your ',
): string | null {
  const { pools, spots } = changesOf(crew)
  const { pick, ban } = countPlaced(series.games)
  const parts = [
    pools > 0 && `${whose}notes on ${plural(pools, 'player')}`,
    spots > 0 && plural(spots, 'lineup change'),
    matchup !== null && `the matchup ${matchup}`,
    pick + ban > 0 &&
      `the series, with ${list.format([pick > 0 && plural(pick, 'pick'), ban > 0 && plural(ban, 'ban')].filter((part) => part !== false))}`,
    twin !== undefined && 'a second plan of it',
    notes !== undefined && `${whose}staff notes`,
  ].filter((part) => part !== false)
  return parts.length > 0 ? list.format(parts) : null
}

/** Everything that going back to the original data would take, said before doing it. */
export function lossCopy(
  crew: Crew,
  series: Series,
  matchup: string | null,
  also?: Pick<Plan, 'twin' | 'notes'>,
): string {
  const work = workCopy(crew, series, matchup, also)
  return work ? `This removes ${work}.` : 'There is nothing of yours to remove.'
}

/** Why a file was not opened. It never repeats what the file says: that text is not ours. */
export const REFUSED: Record<Exclude<Problem, 'two-spots'>, string> = {
  size: 'It is larger than 64 KB, and the files of this app are far smaller.',
  damaged: 'It is incomplete, or holds something that this app does not write.',
  'other-app': 'It is not a file of FearlessRunway.',
  version: 'It is from another version of the app.',
  matchup: 'Its matchup has a team that is not here.',
  series: 'Its series has a champion, a turn or a game that this app does not know.',
  lineups: 'Its lineups have a player or a spot that this app does not know.',
  'other-plan': 'Its second plan has something that this app does not know.',
  notes: `Its staff notes are longer than ${NOTES.characters} characters or ${NOTES.lines} lines, or are not plain text.`,
  pools: 'Its notes have a player or a champion that this app does not know, or more than 20 for one player.',
}

/** Why the plan of a link was not opened, for whoever got it: what to do is to ask for it again. */
export const LINK_REFUSED: Record<Exclude<Problem, 'two-spots'> | 'unsupported' | 'players', string> = {
  ...REFUSED,
  size: 'The link is longer than any that this app makes. Ask for a file of the plan instead.',
  damaged: 'The link is cut or damaged. Ask for it again, or for a file of the plan.',
  'other-app': 'The link is cut or damaged. Ask for it again, or for a file of the plan.',
  version: 'The link is from another version of the app. Ask for a new one.',
  unsupported: 'This browser is too old to open links with a plan. Ask for a file of it instead.',
  players: 'The players did not load, so its lineups cannot be checked. The link is fine.',
}

const PARTS: Partial<Record<Problem, string>> = {
  matchup: 'the matchup and its series',
  series: 'the series',
  lineups: 'the lineup changes',
  'two-spots': 'the lineup changes',
  pools: 'your notes on the players',
  'other-plan': 'the second plan',
  notes: 'the staff notes',
}

/** Something saved could not be used. It says what, and what the app did instead. */
export function problemsCopy(problems: Problem[]): { title: string; detail: string } | null {
  const [first] = problems
  if (!first) return null
  if (first === 'version') {
    return {
      title: 'Saved by another version of the app.',
      detail: 'It cannot be read here, so this is the original data.',
    }
  }
  const parts = problems.flatMap((problem) => PARTS[problem] ?? [])
  return parts.length === 0
    ? { title: 'What you had saved is damaged.', detail: 'It cannot be read, so this is the original data.' }
    : {
        title: 'Part of what you had saved could not be read:',
        detail: `${list.format(parts)}. The rest is here.`,
      }
}
