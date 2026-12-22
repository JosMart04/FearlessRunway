import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import * as m from 'motion/react-m'
import { hasGames, NO_GAMES_COPY } from '../../engine/champions.ts'
import type { LightState, Runway } from '../../engine/runway.ts'
import type { Planner } from '../../data/planner.ts'
import { LightMark } from '../../ui/LightMark.tsx'
import { Changing } from './Changing.tsx'
import {
  laneCopy,
  LEVEL_NAMES,
  lightCopy,
  outsideNote,
  recordNote,
  ROLE_NAMES,
} from './copy.ts'
import type { Focus } from './focus.ts'
import type { Dragged } from './useDrag.ts'
import { STEP } from './wave.ts'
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
  /** The same runway if the focused champion were played or banned now. */
  preview: { runway: Runway; games: Runway[] } | null
  /** The same runway before the last action, while the change is being shown. */
  wave: { id: number; runway: Runway; games: Runway[]; delay: number } | null
  onHover?: (focus: Focus | null) => void
  /** Click, or Enter with the keyboard. */
  onActivate: (focus: Focus) => void
  onDragStart?: (event: PointerEvent, dragged: Dragged) => void
  /** Said next to a pick from outside the pool, where the usual words do not fit. */
  outsideText?: string
  /** Opens the pool of an empty runway, to write in it. Not where pools are only read. */
  onFill?: () => void
}

/** Rows that fit between the near end and the games. A longer pool stands closer together. */
const ROOMY = 16
const DENSE = 20

interface Item {
  championId: string
  state: LightState
  games: number | null
  added?: boolean
  marked?: boolean
  removed?: boolean
}

export function Lane(props: Props) {
  const { runway, games, game, index, contested, planner, championName } = props
  const { selected, preview, wave, onHover, onActivate, onDragStart, onFill, outsideText } = props
  const { side, starter, lights, options, picked, record, level } = runway
  const { role } = starter
  const list = useRef<HTMLUListElement>(null)

  const status = LEVEL_NAMES[level]
  const [first, second] = laneCopy(runway, planner, championName)
  const lineClass = `lane__line ${runway.pickedBefore === null ? '' : 'lane__line--broken'}`
  const here = selected?.side === side && selected.role === role ? selected : null
  const chosen = here?.kind === 'champion' ? here.championId : null
  // A pick from outside the comfort pool has no light, but it has to be seen.
  const outside = picked && !lights.some((light) => light.championId === picked) ? picked : null
  const removed = (starter.removed ?? []).filter((light) => light.championId !== outside)
  const all: Item[] = [
    ...lights,
    ...removed.map((light) => ({ ...light, state: { kind: 'available' } as const, removed: true })),
    ...(outside
      ? [{ championId: outside, state: outsideState(runway), games: null }]
      : []),
  ]
  // Every light counts, but not every one fits: the rest are one click away.
  const items = all.length > DENSE ? all.slice(0, DENSE - 1) : all
  const hidden = all.length - items.length
  const counted = lights.length + removed.length > 0
  // One stop for the Tab key per runway. The arrows move inside it.
  const stop = Math.max(0, items.findIndex((light) => light.championId === chosen))

  const goingOut = new Set(
    preview?.runway.lights
      .filter((light) => light.state.kind !== 'available')
      .map((light) => light.championId),
  )
  const before = new Map(wave?.runway.lights.map((light) => [light.championId, light.state]))
  const wasOut = new Set(wave?.runway.starter.removed?.map((light) => light.championId))
  const wasAt = ({ championId, state, added, removed: isOut }: Item) => {
    if (!wave) return undefined
    const was = before.get(championId)
    if (was) {
      return !sameState(was, state) || isOut
        ? { state: was, contested: contested.has(championId), added }
        : undefined
    }
    // Not there a moment ago: the coach has just turned it on, or put it back.
    if (isOut || state.kind !== 'available') return undefined
    return wasOut.has(championId) ? { state, removed: true } : { state, added, dark: true }
  }
  /** What the record cannot say of a light in games. */
  const noteOf = ({ championId, added, removed: isOut }: Item) => {
    if (isOut) return 'removed by you'
    if (championId === outside) return outsideNote(runway, championId)
    return added && !hasGames(championId) ? NO_GAMES_COPY : undefined
  }
  const turnsCritical = wave && level === 'critical' && wave.runway.level !== 'critical'
  const previewed = preview && preview.runway.options !== options ? preview.runway : null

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
      {turnsCritical && (
        <m.span
          key={wave.id}
          className="lane__pulse"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.32, 0] }}
          transition={{ duration: 0.9, delay: wave.delay + 0.3 }}
        />
      )}

      <button
        type="button"
        className="lane__threshold"
        aria-pressed={here?.kind === 'runway'}
        onClick={() => onActivate({ kind: 'runway', side, role })}
      >
        {counted && (
          <span className={`lane__number ${previewed ? 'lane__number--preview' : ''}`}>
            {previewed ? (
              previewed.options
            ) : (
              <Changing
                key={wave?.id}
                value={options}
                was={wave?.runway.options}
                delay={wave?.delay ?? 0}
              />
            )}
          </span>
        )}
        <span className="lane__who">
          <strong>{ROLE_NAMES[role]}</strong> {starter.player ?? 'Open spot'}
        </span>
        {status && <span className="lane__status">{status}</span>}
        {first && <span className={lineClass}>{first}</span>}
        {second && <span className={lineClass}>{second}</span>}
      </button>

      <div className="lane__body">
        {items.length > 0 && (
          <ul
            className={`lane__lights ${items.length + (hidden > 0 ? 1 : 0) > ROOMY ? 'lane__lights--dense' : ''}`}
            ref={list}
          >
            {items.map((item, position) => {
              const { championId, state, games: played, added, marked, removed: isOut } = item
              const isContested = contested.has(championId) && state.kind === 'available' && !isOut
              const isOutside = championId === outside
              return (
                <li
                  key={championId}
                  className={[
                    'light',
                    `light--${state.kind}`,
                    isOutside && 'light--outside',
                    isOut && 'light--removed',
                    state.kind === 'available' && goingOut.has(championId) && 'light--going-out',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{ '--row': Math.floor(position / 2) } as CSSProperties}
                >
                  <button
                    type="button"
                    className="light__button"
                    tabIndex={position === stop ? 0 : -1}
                    aria-pressed={championId === chosen}
                    aria-label={lightCopy(
                      championName(championId),
                      state,
                      isContested,
                      played,
                      record,
                      { added, marked, note: noteOf(item) },
                    )}
                    onClick={() => onActivate({ kind: 'champion', championId, side, role })}
                    onKeyDown={onArrow}
                    onPointerEnter={(event) =>
                      event.pointerType !== 'touch' &&
                      onHover?.({ kind: 'champion', championId, side, role })
                    }
                    onPointerLeave={() => onHover?.(null)}
                    onFocus={(event) =>
                      event.currentTarget.matches(':focus-visible') &&
                      onHover?.({ kind: 'champion', championId, side, role })
                    }
                    onBlur={() => onHover?.(null)}
                    onPointerDown={(event) =>
                      state.kind === 'available' && !isOut && onDragStart?.(event, { championId, side, role })
                    }
                  >
                    <LightMark
                      key={wave?.id}
                      state={state}
                      contested={isContested}
                      outside={isOutside}
                      added={added}
                      marked={marked}
                      removed={isOut}
                      was={wasAt(item)}
                      delay={wave?.delay}
                    />
                    <span className="light__name">
                      {championName(championId)}
                      {isOutside && <small>{outsideText ?? outsideNote(runway, championId)}</small>}
                    </span>
                  </button>
                </li>
              )
            })}
            {hidden > 0 && (
              <li className="light light--more" style={{ '--row': Math.floor(items.length / 2) } as CSSProperties}>
                <button type="button" className="light__button" tabIndex={-1} onClick={onFill}>
                  {hidden} more
                </button>
              </li>
            )}
          </ul>
        )}
        {!counted && (
          <div className="lane__note">
            <p>{recordNote(record, starter)}</p>
            {onFill && (
              <button type="button" className="button lane__fill" onClick={onFill}>
                Add champions
              </button>
            )}
          </div>
        )}
      </div>

      {counted && (
        <ol className="lane__games" aria-label="Comfort picks to choose from in each game">
          {games.map((view, number) => {
            const next = preview?.games[number]
            const changes = next && next.options !== view.options
            // The wave starts at the game of the action and travels to the ones after it.
            const delay = (wave?.delay ?? 0) + 0.12 + STEP * Math.max(0, number - game)
            return (
              <li
                key={number}
                className={`lane__game lane__game--${(changes ? next : view).level} ${changes ? 'lane__game--preview' : ''}`}
                aria-current={number === game ? 'step' : undefined}
                style={wave ? { transitionDelay: `${delay}s` } : undefined}
              >
                <span className="visually-hidden">Game {number + 1}: </span>
                {changes ? (
                  next.options
                ) : (
                  <Changing
                    key={wave?.id}
                    value={view.options}
                    was={wave?.games[number]?.options}
                    delay={delay}
                  />
                )}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

const sameState = (a: LightState, b: LightState) =>
  a.kind === b.kind && (a.kind !== 'used' || b.kind !== 'used' || a.game === b.game)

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
