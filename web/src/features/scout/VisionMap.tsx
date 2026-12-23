import { useEffect, useId, useState } from 'react'
import type { Planner } from '../../data/planner.ts'
import type { Vision } from '../../data/vision.ts'
import type { Team } from '../../engine/types.ts'
import {
  busiest,
  perGame,
  placeOf,
  viewOf,
  type Place,
  type SideFilter,
  type WardFilter,
} from '../../engine/vision.ts'
import { number, plural, ROLE_NAMES } from '../../ui/format.ts'
import { perGameCopy } from './copy.ts'
import { RiftMap } from './RiftMap.tsx'
import { SquareTable } from './SquareTable.tsx'
import './VisionMap.css'

interface Props {
  load: () => Promise<Vision>
  /** Position of the team in the planner. */
  index: number
  team: Team
  planner: Planner
  league: string
}

type State = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; vision: Vision }

const SIDES: Record<SideFilter, string> = { both: 'Both sides', blue: 'Blue side', red: 'Red side' }
const LISTED = 5

/** Where a team or one of its players places Control Wards. */
export function VisionMap({ load, index, team, planner, league }: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [player, setPlayer] = useState<number | null>(null)
  const [filter, setFilter] = useState<WardFilter>({ side: 'both', band: null })
  const [difference, setDifference] = useState(false)
  const [pointed, setPointed] = useState<number[]>([])
  const [inTable, setInTable] = useState(false)
  const tableId = useId()

  useEffect(() => {
    let current = true
    load().then(
      (vision) => current && setState({ kind: 'ready', vision }),
      (error: unknown) => {
        console.error(error)
        if (current) setState({ kind: 'failed' })
      },
    )
    return () => {
      current = false
    }
  }, [load, attempt])

  if (state.kind === 'loading') return <p role="status">Drawing the map…</p>
  if (state.kind === 'failed') {
    return (
      <p role="alert">
        The map could not be loaded.{' '}
        <button
          type="button"
          className="link"
          onClick={() => {
            setState({ kind: 'loading' })
            setAttempt(attempt + 1)
          }}
        >
          Try again
        </button>
      </p>
    )
  }

  const { vision } = state
  const { team: whole, players } = vision.teams[index]!
  // The map of a spot belongs to its projected starter, not to somebody the coach put there.
  const report = {
    team: whole,
    players: players.map((one, at) => (team.starters[at]!.changed ? null : one)),
  }
  // A new lineup without games as a team still has its players.
  const first = report.team ? null : report.players.findIndex((one) => one !== null)
  const who = player ?? first
  const view = viewOf(vision, index, who, filter)
  if (!view) return <p>No Control Wards in this data.</p>

  const starter = who === null ? null : team.starters[who]!
  const role = who === null ? null : report.players[who]!.role
  const name = starter?.player ?? team.name
  const base =
    role === null
      ? `the ${league} games without ${team.name}`
      : `the other players who usually play ${ROLE_NAMES[role]}, ${planner.leagues.join(' and ')}`
  const atBase = (who === null ? report.team! : report.players[who]!).atBase
  const list: Place[] = difference
    ? [...view.more, ...view.fewer].map((square) => ({ name: placeOf(square), squares: [square] }))
    : busiest(view.own, LISTED)
  const line = (squares: number[]) =>
    `${perGameCopy(perGame(view.own, squares))} per game, league ${perGameCopy(perGame(view.league, squares))}`
  const upper = (text: string) => text[0]!.toUpperCase() + text.slice(1)
  const lower = (text: string) => text[0]!.toLowerCase() + text.slice(1)
  const minutes = ([from, to]: Vision['bands'][number]) => (to === null ? `Minute ${from} on` : `Minutes ${from} to ${to}`)
  const chip = (key: string, text: string, pressed: boolean, onClick: () => void, disabled = false) => (
    <button key={key} type="button" className="chip" aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      {text}
    </button>
  )

  return (
    <div className="vision">
      <div className="vision__map">
        <figure>
          <RiftMap view={view} difference={difference} pointed={pointed} onPoint={setPointed} />
          <figcaption>
            <strong>Each ward counts where the player stood when placing it, not where the ward is.</strong>{' '}
            Control Wards only: trinket wards are not included.
          </figcaption>
        </figure>
        {/* The drawing says nothing to a keyboard or a screen reader. This does, with the same numbers. */}
        <button
          type="button"
          className="button button--small vision__toggle"
          aria-expanded={inTable}
          aria-controls={inTable ? tableId : undefined}
          onClick={() => setInTable(!inTable)}
        >
          Read every square in a table
        </button>
        {inTable && (
          <SquareTable
            id={tableId}
            {...{ view, name }}
            filters={`${lower(SIDES[filter.side])}, ${filter.band === null ? 'whole game' : lower(minutes(vision.bands[filter.band]!))}`}
          />
        )}
      </div>
      <div className="vision__side">
        <div className="vision__filters">
          <div role="group" aria-label="Who places them">
            {report.team && chip('team', team.name, who === null, () => setPlayer(null))}
            {team.starters.map((one, at) =>
              chip(
                one.role,
                one.player ?? `${ROLE_NAMES[one.role]}: open spot`,
                who === at,
                () => setPlayer(at),
                report.players[at] === null,
              ),
            )}
          </div>
          <div role="group" aria-label="Part of the game">
            {chip('all', 'Whole game', filter.band === null, () => setFilter({ ...filter, band: null }))}
            {vision.bands.map((band, at) =>
              chip(`${band[0]}`, minutes(band), filter.band === at, () => setFilter({ ...filter, band: at })),
            )}
          </div>
          <div role="group" aria-label="Side of the map">
            {(Object.keys(SIDES) as SideFilter[]).map((side) =>
              chip(side, SIDES[side], filter.side === side, () => setFilter({ ...filter, side })),
            )}
          </div>
          <div role="group" aria-label="What the map shows">
            {chip('density', 'Where they ward', !difference, () => setDifference(false))}
            {chip('difference', 'Difference with the league', difference, () => setDifference(true))}
          </div>
        </div>

        <p className="vision__sample">
          {name}: {plural(view.own.wards, 'Control Ward')} in {plural(view.own.games, 'game')}.
          {role !== null && starter!.role !== role && ` Record as ${role}, the usual role.`} League:{' '}
          {number(view.league.wards)} in {number(view.league.games)}, {base}.
        </p>
        {/* It takes the place of the list, so that the page does not move under the pointer. */}
        <h3>{difference ? 'Clearly over or under the league' : 'Where they place most'}</h3>
        {list.length > 0 ? (
          <ul className="vision__list">
            {list.map(({ name: spot, squares }) => (
              <li
                key={squares[0]}
                onPointerEnter={() => setPointed(squares)}
                onPointerLeave={() => setPointed([])}
              >
                <span>
                  {upper(spot)}
                  {difference && (
                    <strong>{view.more.includes(squares[0]!) ? ', more' : ', fewer'}</strong>
                  )}
                </span>
                <span>{line(squares)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>No square is clearly different from the league with these games.</p>
        )}
        <p className="vision__point" aria-live="off">
          {pointed.length === 0
            ? 'Point at a square to read it, or at a place to find it on the map.'
            : `${upper(placeOf(pointed[0]!))}, ${plural(pointed.length, 'square')}: ${line(pointed)}.`}
        </p>
        <p className="luck">
          {(difference || inTable) &&
            `A square is marked only with ${vision.minimumWards} wards or more, and when the gap is larger than what luck gives 99% of the time. `}
          {team.name} always starts at the bottom left: red side is mirrored across the river.
          {atBase > 0 &&
            ` ${number(atBase)} more were recorded with the player at the own base and are not on the map.`}
        </p>
      </div>
    </div>
  )
}
