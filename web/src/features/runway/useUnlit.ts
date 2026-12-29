import { useMemo } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Planner } from '../../data/planner.ts'
import { recordOf } from '../../engine/runway.ts'
import type { Starter } from '../../engine/types.ts'
import { playedOnce, unlitOf, type Unlit } from '../../engine/unlit.ts'
import { firstDayOf } from './practice-copy.ts'
import { useOwnGames } from './useOwnGames.ts'

/** The games of an open spot, or the ones from another role, say nothing of a runway. */
const canHaveOlder = (starter: Starter) => !['open-spot', 'no-games', 'new-role'].includes(recordOf(starter))

/** The champions that a player had before the year of the comfort picks, once the games that say it have come. */
export function useUnlit(starter: Starter, planner: Planner, load: Dataset['loadOwnGames']) {
  const { own, retry } = useOwnGames(load, starter.playerId)
  const names = useMemo(() => new Map(planner.champions.map(({ id, name }) => [id, name])), [planner])
  const { unlit, once } = useMemo((): { unlit: Unlit[]; once: string[] } => {
    if (own.kind !== 'ready') return { unlit: [], once: [] }
    const source = { starter, games: own.games, firstDay: firstDayOf(planner), nameOf: (id: string) => names.get(id) ?? id }
    return { unlit: unlitOf(source), once: playedOnce(source) }
  }, [own, starter, planner, names])
  const canHave = canHaveOlder(starter)
  return {
    unlit,
    /** Played once in the year, and in no list. */
    once,
    isWaiting: canHave && own.kind === 'loading',
    hasFailed: canHave && own.kind === 'failed',
    retry,
  }
}
