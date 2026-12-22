import type { CSSProperties } from 'react'
import type { Runway } from '../../engine/runway.ts'
import type { Planner } from '../../data/planner.ts'
import { LightMark } from '../../ui/LightMark.tsx'
import { LEVEL_NAMES, recordNote, ROLE_NAMES, sampleCopy } from './copy.ts'
import './Lane.css'

/** How much each lane narrows and leans at the horizon, in percent of its width. */
const NARROW = 5
const LEAN = 5

interface Props {
  runway: Runway
  /** The same runway in each game of the series. */
  games: Runway[]
  game: number
  /** Position from left to right: outer lanes lean towards the horizon. */
  index: number
  contested: ReadonlySet<string>
  planner: Planner
  championName: (id: string) => string
}

export function Lane({ runway, games, game, index, contested, planner, championName }: Props) {
  const { side, starter, lights, options, record, level } = runway
  const note = recordNote(record, starter)
  const role = ROLE_NAMES[starter.role]
  const status = LEVEL_NAMES[level]

  return (
    <section
      className={`lane lane--${side} lane--${level}`}
      style={
        { '--narrow': `${NARROW}%`, '--lean': `${(2 - index) * LEAN}%` } as CSSProperties
      }
      aria-label={`${role}, ${starter.player ?? 'open spot'}`}
    >
      <svg className="lane__edges" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <Edges lean={(2 - index) * LEAN} />
      </svg>

      <header className="lane__threshold">
        <span className="lane__number">{lights.length > 0 ? options : ''}</span>
        <span className="lane__who">
          <strong>{role}</strong> {starter.player ?? 'Open spot'}
        </span>
        {status && <span className="lane__status">{status}</span>}
        {lights.length > 0 && (
          <span className="lane__sample">{sampleCopy(runway, planner, championName)}</span>
        )}
      </header>

      {lights.length > 0 ? (
        <ul className="lane__lights">
          {lights.map((light, position) => (
            <li
              key={light.championId}
              className={`light light--${light.state.kind}`}
              style={{ '--row': Math.floor(position / 2) } as CSSProperties}
            >
              <LightMark state={light.state} contested={contested.has(light.championId)} />
              <span className="light__name">{championName(light.championId)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="lane__note">{note}</p>
      )}

      {lights.length > 0 && (
        <ol className="lane__games" aria-label="Comfort picks to choose from in each game">
          {games.map((view, number) => (
            <li
              key={number}
              className={`lane__game lane__game--${view.level}`}
              aria-current={number === game ? 'step' : undefined}
            >
              <span className="visually-hidden">Game {number + 1}: </span>
              {view.options}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** Runway outline, drawn for the near end at the bottom. The rival's block flips it. */
function Edges({ lean }: { lean: number }) {
  const left = NARROW + lean
  const right = 100 - NARROW + lean
  return (
    <>
      <path className="lane__surface" d={`M${left} 0H${right}L100 100H0Z`} />
      <path className="lane__edge" d={`M${left} 0L0 100M${right} 0L100 100`} />
      <path className="lane__centre" d={`M${50 + lean} 0L50 100`} />
    </>
  )
}
