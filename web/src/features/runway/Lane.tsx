import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import type { LightState, Runway } from '../../engine/runway.ts'
import type { Planner } from '../../data/planner.ts'
import { LightMark } from '../../ui/LightMark.tsx'
import { laneCopy, LEVEL_NAMES, lightCopy, recordNote, ROLE_NAMES } from './copy.ts'
import type { Focus } from './focus.ts'
import type { Dragged } from './useDrag.ts'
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
  selected: Focus | null
  /** Click, or Enter with the keyboard. */
  onActivate: (focus: Focus) => void
  onDragStart: (event: PointerEvent, dragged: Dragged) => void
}

export function Lane(props: Props) {
  const { runway, games, game, index, contested, planner, championName } = props
  const { selected, onActivate, onDragStart } = props
  const { side, starter, lights, options, picked, record, level } = runway
  const { role } = starter
  const list = useRef<HTMLUListElement>(null)

  const status = LEVEL_NAMES[level]
  const [first, second] = laneCopy(runway, planner, championName)
  const here = selected?.side === side && selected.role === role ? selected : null
  const chosen = here?.kind === 'champion' ? here.championId : null
  // A pick from outside the comfort pool has no light, but it has to be seen.
  const outside = picked && !lights.some((light) => light.championId === picked) ? picked : null
  const items: { championId: string; state: LightState; games: number | null }[] = [
    ...lights,
    ...(outside
      ? [{ championId: outside, state: outsideState(runway), games: null }]
      : []),
  ]
  // One stop for the Tab key per runway. The arrows move inside it.
  const stop = Math.max(0, items.findIndex((light) => light.championId === chosen))

  const onArrow = (event: KeyboardEvent) => {
    const away = side === 'us' ? 'ArrowUp' : 'ArrowDown'
    const back = side === 'us' ? 'ArrowDown' : 'ArrowUp'
    const steps: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, [away]: 2, [back]: -2 }
    const step = steps[event.key]
    if (!step) return
    event.preventDefault()
    const buttons = [...list.current!.querySelectorAll('button')]
    buttons[buttons.indexOf(event.target as HTMLButtonElement) + step]?.focus()
  }

  return (
    <section
      className={`lane lane--${side} lane--${level}`}
      data-lane={`${side}-${role}`}
      style={
        { '--narrow': `${NARROW}%`, '--lean': `${(2 - index) * LEAN}%` } as CSSProperties
      }
      aria-label={`${ROLE_NAMES[role]}, ${starter.player ?? 'open spot'}`}
    >
      <svg className="lane__edges" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <Edges lean={(2 - index) * LEAN} />
      </svg>

      <button
        type="button"
        className="lane__threshold"
        aria-pressed={here?.kind === 'runway'}
        onClick={() => onActivate({ kind: 'runway', side, role })}
      >
        <span className="lane__number">{lights.length > 0 ? options : ''}</span>
        <span className="lane__who">
          <strong>{ROLE_NAMES[role]}</strong> {starter.player ?? 'Open spot'}
        </span>
        {status && <span className="lane__status">{status}</span>}
        {first && <span className="lane__line">{first}</span>}
        {second && <span className="lane__line">{second}</span>}
      </button>

      <div className="lane__body">
        {lights.length === 0 && <p className="lane__note">{recordNote(record, starter)}</p>}
        {items.length > 0 && (
          <ul className="lane__lights" ref={list}>
            {items.map(({ championId, state, games: played }, position) => {
              const isContested = contested.has(championId) && state.kind === 'available'
              const isOutside = championId === outside
              return (
                <li
                  key={championId}
                  className={`light light--${state.kind} ${isOutside ? 'light--outside' : ''}`}
                  style={{ '--row': Math.floor(position / 2) } as CSSProperties}
                >
                  <button
                    type="button"
                    className="light__button"
                    tabIndex={position === stop ? 0 : -1}
                    aria-pressed={championId === chosen}
                    aria-label={lightCopy(championName(championId), state, isContested, played)}
                    onClick={() => onActivate({ kind: 'champion', championId, side, role })}
                    onKeyDown={onArrow}
                    onPointerDown={(event) =>
                      state.kind === 'available' && onDragStart(event, { championId, side, role })
                    }
                  >
                    <LightMark state={state} contested={isContested} outside={isOutside} />
                    <span className="light__name">
                      {championName(championId)}
                      {isOutside && <small>not a comfort pick</small>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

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

const outsideState = ({ pickedBefore }: Runway): LightState =>
  pickedBefore === null ? { kind: 'picked' } : { kind: 'used', game: pickedBefore }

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
