import { useState, type Ref } from 'react'
import { hasGames, NO_GAMES_COPY } from '../../engine/champions.ts'
import type { Edit } from '../../engine/crew.ts'
import type { Starter } from '../../engine/types.ts'
import { ChampionSearch } from '../runway/ChampionSearch.tsx'
import { cannotAdd, nameOfStarter } from './copy.ts'

interface Props {
  starter: Starter
  champions: { id: string; name: string }[]
  onEdit: (championId: string, edit: Edit) => void
  ref: Ref<HTMLInputElement>
}

/** Writing a champion and Enter adds it. The box stays ready for the next one. */
export function PoolSearch({ starter, champions, onEdit, ref }: Props) {
  const [message, setMessage] = useState<string | null>(null)
  const { lights, removed = [] } = starter
  const about = (championId: string) => {
    const light = lights.find((one) => one.championId === championId)
    if (light?.practice) return 'To practice'
    if (light) return light.added ? 'On your list' : 'Comfort pick'
    if (removed.some((one) => one.championId === championId)) return 'Removed by you'
    return hasGames(championId) ? null : NO_GAMES_COPY
  }
  const choose = (championId: string) => {
    const name = champions.find(({ id }) => id === championId)!.name
    const reason = cannotAdd(starter, championId, name)
    if (!reason) onEdit(championId, 'add')
    setMessage(reason ?? `${name} added for ${nameOfStarter(starter)}.`)
  }
  return (
    <div className="pool__add">
      <ChampionSearch
        ref={ref}
        inPanel
        label="Champion to add"
        placeholder="Type a champion, then Enter"
        champions={champions}
        unavailable={about}
        onChoose={choose}
      />
      <p className="pool__message" role="status">
        {message}
      </p>
    </div>
  )
}
