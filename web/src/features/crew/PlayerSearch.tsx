import { useMemo, useRef, useState } from 'react'
import type { Planner } from '../../data/planner.ts'
import type { Players } from '../../data/players.ts'
import { personOf, seatOf, seatOfPerson, seatPerson, seatsNow, type Crew } from '../../engine/crew.ts'
import type { Role } from '../../engine/types.ts'
import { ROLE_NAMES } from '../../ui/format.ts'
import { Confirm } from '../../ui/Confirm.tsx'
import { ChampionSearch } from '../runway/ChampionSearch.tsx'

interface Props {
  planner: Planner
  players: Players
  crew: Crew
  team: string
  role: Role
  onChange: (crew: Crew, message: string) => void
}

/** Names of players have numbers and accents: only spaces and signs are left out. */
const plain = (text: string) => text.toLowerCase().replaceAll(/[^\p{L}\p{N}]/gu, '')

/** Puts somebody else in a spot. Nobody can be in two: a starter of another team is swapped. */
export function PlayerSearch({ planner, players, crew, team, role, onChange }: Props) {
  const box = useRef<HTMLInputElement>(null)
  const [asked, setAsked] = useState<string | null>(null)
  const { teams } = planner
  const seat = seatOf(team, role)
  const now = useMemo(() => seatsNow(teams, crew.seats), [teams, crew])
  const here = now.get(seat)!

  /** Everybody with a name: the dataset, and projected starters without a single game. */
  const people = useMemo(() => {
    const known = players.players.map(({ id, name, role: usual, team: last }) => ({
      id,
      name,
      about: [usual && ROLE_NAMES[usual], players.teams[last]].filter(Boolean).join(', '),
    }))
    const ids = new Set(known.map(({ id }) => id))
    const starters = teams.flatMap(({ name, starters: list }) =>
      list.map((starter) => ({ id: personOf(name, starter), name: starter.player, role: starter.role })),
    )
    const nameOf = new Map(starters.map(({ id, name }) => [id, name]))
    return [
      ...known.map((person) => ({ ...person, name: nameOf.get(person.id) ?? person.name })),
      ...starters.flatMap(({ id, name, role: usual }) =>
        ids.has(id) || name === null ? [] : [{ id, name, about: `${ROLE_NAMES[usual]}, no games in this data` }],
      ),
    ]
  }, [players, teams])
  const nameOf = (id: string) => people.find((person) => person.id === id)?.name ?? 'the open spot'
  const spotOf = (id: string) => {
    const [where, spot] = (seatOfPerson(teams, crew.seats, id) ?? '').split(/:(?=\w+$)/)
    return where && spot ? `${where} ${ROLE_NAMES[spot as Role]}` : null
  }

  const own = teams.find(({ name }) => name === team)!.starters.find((starter) => starter.role === role)!
  const projected = personOf(team, own)
  const spot = `${team} ${ROLE_NAMES[role]}`

  const put = (person: string) => {
    const from = spotOf(person)
    onChange(
      seatPerson(teams, crew, seat, person),
      from
        ? `Swapped: ${nameOf(person)} to ${spot}, ${nameOf(here)} to ${from}.`
        : `${nameOf(person)} takes the place of ${nameOf(here)} in ${spot}.`,
    )
  }
  const ask = (person: string) => {
    if (person === here) return
    if (spotOf(person)) setAsked(person)
    else put(person)
  }

  return (
    <div className="change">
      <ChampionSearch
        ref={box}
        inPanel
        kind="player"
        plain={plain}
        label={`Player for ${spot}`}
        placeholder="Change player: type a name"
        champions={people}
        unavailable={(id) =>
          id === here ? 'Plays here' : (spotOf(id) ?? people.find((person) => person.id === id)!.about)
        }
        onChoose={ask}
      />
      {projected !== here && (
        <button type="button" className="button" onClick={() => ask(projected)}>
          Bring back {own.player ?? 'the open spot'}
        </button>
      )}
      {asked && (
        <Confirm
          title={`${nameOf(asked)} already has a spot.`}
          action="Swap them"
          cancel="Cancel"
          onConfirm={() => put(asked)}
          onClose={() => setAsked(null)}
        >
          <p>Nobody can be in two spots at once. If you go on, they swap:</p>
          <p>
            <strong>{nameOf(asked)}</strong> goes from {spotOf(asked)} to {spot}.
            <br />
            <strong>{upper(nameOf(here))}</strong> goes from {spot} to {spotOf(asked)}.
          </p>
        </Confirm>
      )}
    </div>
  )
}

const upper = (text: string) => text[0]!.toUpperCase() + text.slice(1)
