import type { ComponentProps } from 'react'
import type { Runway } from '../../engine/runway.ts'
import { CountStrip } from './CountStrip.tsx'
import { allGamesCopy } from './one-role-copy.ts'
import { alsoAskedCopy, foldCopy, numberCopy, playedBeforeCopy, withoutAsked } from './practice-copy.ts'
import { useUnlit } from './useUnlit.ts'
import { WhatToPractice } from './WhatToPractice.tsx'

interface Props extends ComponentProps<typeof WhatToPractice> {
  game: number
  /** The runway of this player in every game. */
  games: Runway[]
  /** Opens the pool, to add, remove or mark champions. */
  pool: { name: string; onOpen: () => void }
  /** The same player in the view of one role. */
  onAllGames: () => void
}

/**
 * What the staff can do about a player of ours: say which champions of before they still have and, folded under it, what
 * else they could practice. With nobody to ask about, the list is what there is, and it is open.
 */
export function OurPlayer({ game, games, pool, onAllGames, ...rest }: Props) {
  const { runway, planner, list, championName, loadOwnGames, length } = rest
  const { starter } = runway
  const { unlit, isWaiting } = useUnlit(starter, planner, loadOwnGames)
  const asked = unlit.map(({ championId }) => championId)
  const isFolded = isWaiting || asked.length > 0
  const others = withoutAsked(list, new Set(asked), length)
  const count = others.shown.length + others.more.length
  const both = [...list.shown, ...list.more, ...list.marked].map(({ championId }) => championId).filter((id) => asked.includes(id))
  const answered = starter.lights.filter((light) => light.added && asked.includes(light.championId)).length
  const allGames = (
    <button id="see-games" type="button" className="link" onClick={onAllGames}>
      {allGamesCopy(length)}
    </button>
  )
  const also = both.length > 0 && (
    <p className="practice-fold__both">{alsoAskedCopy(both.map(championName), starter.player!, length)}</p>
  )
  return (
    <>
      <p className="card__text card__number">
        {numberCopy(runway, game, championName)}{' '}
        {/* Over the list: under it, it would be far below. */}
        <button type="button" className="link" onClick={pool.onOpen}>
          {pool.name}
        </button>
        {!isFolded && <> {allGames}</>}
      </p>
      {isFolded && (
        <div className="played-before">
          <CountStrip {...{ games, game }} />
          <p>
            {isWaiting ? `Reading the games of ${starter.player}…` : playedBeforeCopy(asked.length, answered)} {allGames}
          </p>
        </div>
      )}
      {!isFolded ? (
        <WhatToPractice {...rest} />
      ) : !isWaiting && count + others.marked.length === 0 ? (
        // Every champion of the list is one that the staff is asked about: there is nothing to unfold.
        <div className="practice-fold practice-fold--empty">
          <h3>{foldCopy(0)}</h3>
          {also}
        </div>
      ) : (
        <details key={starter.playerId} className="practice-fold">
          <summary>{foldCopy(isWaiting ? null : count)}</summary>
          <WhatToPractice {...rest} list={others} isFolded />
          {also}
        </details>
      )}
    </>
  )
}
