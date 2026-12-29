import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import * as m from 'motion/react-m'
import { hasGames, NO_GAMES_COPY } from '../../engine/champions.ts'
import type { Ahead } from '../../engine/lookahead.ts'
import { isMilder, type LightState, type Runway } from '../../engine/runway.ts'
import type { Starter } from '../../engine/types.ts'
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
  yoursTitle,
} from './copy.ts'
import type { Focus } from './focus.ts'
import { aheadCopy, chanceNote, WORD } from './look-ahead-copy.ts'
import type { Dragged } from './useDrag.ts'
import { STEP } from './wave.ts'
import './Lane.css'

/** How much each lane narrows and leans at the horizon, in percent of its width. */
export interface Perspective {
  narrow: number
  lean: number
}

interface Props {
  runway: Runway
  /** The same runway in each game of the series. */
  games: Runway[]
  game: number
  /** What would be left in each game, by Look ahead. Null where nothing is estimated. */
  ahead?: (Ahead | null)[] | null
  /** There is room for a row with all of them. */
  hasAheadRow?: boolean
  /** Nothing is planned in any game. */
  isBlank?: boolean
  /** Position from left to right: outer lanes lean towards the horizon. */
  index: number
  perspective: Perspective
  contested: ReadonlySet<string>
  planner: Planner
  championName: (id: string) => string
  selected: Focus | null
  /** The same runway if the focused champion were played or banned now. */
  preview: { runway: Runway; games: Runway[] } | null
  /** The same runway before the last action, while the change is being shown. */
  wave: { id: number; runway: Runway; games: Runway[]; delay: number } | null
  /** What the mouse is over, or what the keyboard is on. Null when it leaves. */
  onHover?: (focus: Focus | null, by: 'pointer' | 'keyboard') => void
  /** Click, or Enter with the keyboard. */
  onActivate: (focus: Focus) => void
  onDragStart?: (event: PointerEvent, dragged: Dragged) => void
  /** Said next to a pick from outside the pool, where the usual words do not fit. */
  outsideText?: string
  /** Who really made the pick, when it was not this player: the pool of the runway is of somebody else. */
  thatDay?: string | null
  /** Opens the pool of an empty runway, to write in it. Not where pools are only read. */
  onFill?: () => void
}

/** Lights that a runway has without standing closer together, and the most that it shows. */
const ROOMY = 16
const DENSE = 20
/** Rows that every runway has, however short its pool is: the text of an empty one needs them. */
const ROWS = 7

/**
 * Rows of lights that a runway keeps free: the ones of its pool with one more, for a pick from outside.
 * They never depend on the draft, so placing something moves nothing.
 */
export function rowsOf({ lights, removed = [] }: Starter): number {
  const pool = lights.length + removed.length
  return pool > ROOMY ? DENSE / 2 : Math.max(ROWS, Math.ceil((pool + 1) / 2))
}

const pairs = <T,>(items: T[]): T[][] =>
  Array.from({ length: Math.ceil(items.length / 2) }, (_, row) => items.slice(2 * row, 2 * row + 2))

interface Item {
  championId: string
  state: LightState
  games: number | null
  added?: boolean
  practice?: boolean
  marked?: boolean
  removed?: boolean
}

export function Lane(props: Props) {
  const { runway, games, game, ahead = null, hasAheadRow = false, isBlank = false, index, perspective, contested, planner, championName } = props
  const { selected, preview, wave, onHover, onActivate, onDragStart, onFill, outsideText, thatDay = null } = props
  const { side, starter, lights, options, picked, record, level } = runway
  const { role } = starter
  const list = useRef<HTMLDivElement>(null)
  const { narrow } = perspective
  const lean = (2 - index) * perspective.lean

  const status = LEVEL_NAMES[level]
  const now = ahead?.[game] ?? null
  const previewed = preview && preview.runway.options !== options ? preview.runway : null
  /** While the big number shows what a pick would leave, the estimate of now would not go with it. */
  const beside = previewed ? null : now
  const [first, usual] = laneCopy(runway, planner, championName, beside !== null)
  const lineClass = `lane__line ${runway.pickedBefore === null ? '' : 'lane__line--broken'}`
  const here = selected?.side === side && selected.role === role ? selected : null
  const chosen = here?.kind === 'champion' ? here.championId : null
  // A pick from outside the comfort pool has no light, but it has to be seen.
  const outside = picked && !lights.some((light) => light.championId === picked) ? picked : null
  // Next to a pick from outside there is room for the name of who made it. For one of the pool, it goes with the number.
  const second = thatDay && !outside && runway.pickedBefore === null ? `${runway.left} left, ${thatDay} picked it` : usual
  const removed = (starter.removed ?? []).filter((light) => light.championId !== outside)
  const all: Item[] = [
    ...lights,
    ...removed.map((light) => ({ ...light, state: { kind: 'available' } as const, removed: true })),
    ...(outside
      ? [{ championId: outside, state: outsideState(runway), games: null }]
      : []),
  ]
  const rows = rowsOf(starter)
  const isDense = lights.length + (starter.removed ?? []).length > ROOMY
  // Every light counts, but not every one fits: the rest are one click away.
  const items = all.length > DENSE ? all.slice(0, DENSE - 1) : all
  const hidden = all.length - items.length
  const counted = lights.length + removed.length > 0
  /** With an alert, or while something is being looked at, the games have something to say. */
  const isStill =
    isBlank &&
    (level === 'clear' || level === 'unknown') &&
    !(preview && games.some((view, number) => preview.games[number]!.options !== view.options))
  // One stop for the Tab key per runway. The arrows move inside it.
  const stop = Math.max(0, items.findIndex((light) => light.championId === chosen))

  const goingOut = new Set(
    preview?.runway.lights
      .filter((light) => light.state.kind !== 'available')
      .map((light) => light.championId),
  )
  const before = new Map(wave?.runway.lights.map((light) => [light.championId, light.state]))
  const wasOut = new Set(wave?.runway.starter.removed?.map((light) => light.championId))
  const wasAt = ({ championId, state, added, practice, removed: isOut }: Item) => {
    if (!wave) return undefined
    const was = before.get(championId)
    if (was) {
      return !sameState(was, state) || isOut
        ? { state: was, contested: contested.has(championId), added, practice }
        : undefined
    }
    // Not there a moment ago: the coach has just turned it on, or put it back.
    if (isOut || state.kind !== 'available') return undefined
    return wasOut.has(championId) ? { state, removed: true } : { state, added, practice, dark: true }
  }
  /** What the record cannot say of a light in games. */
  const noteOf = ({ championId, added, removed: isOut }: Item) => {
    if (isOut) return 'removed by you'
    if (championId === outside) return thatDay ? `${thatDay} that day` : outsideNote(runway, championId)
    return added && !hasGames(championId) ? NO_GAMES_COPY : undefined
  }
  const turnsCritical = wave && level === 'critical' && wave.runway.level !== 'critical'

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

  const light = (item: Item, position: number) => {
    const { championId, state, games: played, added, practice, marked, removed: isOut } = item
    const isContested = contested.has(championId) && state.kind === 'available' && !isOut
    const isOutside = championId === outside
    const name = championName(championId)
    // Only the rule speaks of each champion: with a subtraction every lamp stays whole.
    const chance = state.kind === 'available' && !isOut ? now?.chances.get(championId) : undefined
    // If both do not fit, only the longer one is cut.
    const other = items[position % 2 === 0 ? position + 1 : position - 1]
    const otherName = other ? championName(other.championId) : ''
    const gives = isOutside || name.length > otherName.length || (name.length === otherName.length && position % 2 === 1)
    return (
      <div
        key={championId}
        role="listitem"
        data-light={championId}
        className={[
          'light',
          `light--${state.kind}`,
          isOutside && 'light--outside',
          gives && 'light--gives',
          isOut && 'light--removed',
          state.kind === 'available' && goingOut.has(championId) && 'light--going-out',
          chance !== undefined && 'light--level',
        ]
          .filter(Boolean)
          .join(' ')}
        style={chance === undefined ? undefined : ({ '--chance': chance } as CSSProperties)}
      >
        <button
          type="button"
          className="light__button"
          tabIndex={position === stop ? 0 : -1}
          aria-pressed={championId === chosen}
          aria-label={`${lightCopy(name, state, isContested, played, record, {
            added,
            practice,
            marked,
            note: noteOf(item),
          })}${chance === undefined ? '' : `, ${chanceNote(chance, game)}`}`}
          onClick={() => onActivate({ kind: 'champion', championId, side, role })}
          onKeyDown={onArrow}
          onPointerEnter={(event) =>
            event.pointerType !== 'touch' && onHover?.({ kind: 'champion', championId, side, role }, 'pointer')
          }
          onPointerLeave={() => onHover?.(null, 'pointer')}
          onFocus={(event) =>
            event.currentTarget.matches(':focus-visible') &&
            onHover?.({ kind: 'champion', championId, side, role }, 'keyboard')
          }
          onBlur={() => onHover?.(null, 'keyboard')}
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
            practice={practice}
            marked={marked}
            removed={isOut}
            chance={chance}
            was={wasAt(item)}
            delay={wave?.delay}
          />
          <span className="light__name">
            {name}
            {isOutside && <small>{outsideText ?? noteOf(item)}</small>}
          </span>
        </button>
      </div>
    )
  }
  const more = (
    <div key="more" role="listitem" className="light light--more">
      <button type="button" className="light__button" tabIndex={-1} onClick={onFill}>
        {hidden} more
      </button>
    </div>
  )

  return (
    <section
      className={`lane lane--${side} lane--${level} ${isDense ? 'lane--dense' : ''}`}
      data-lane={`${side}-${role}`}
      style={
        { '--narrow': `${narrow}%`, '--lean': `${lean}%`, '--rows': rows } as CSSProperties
      }
      aria-label={`${ROLE_NAMES[role]}, ${starter.player ?? 'open spot'}`}
    >
      <svg className="lane__edges" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <Edges {...{ narrow, lean }} />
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
        {beside && counted && (
          <span className="lane__ahead">
            {aheadCopy(beside)}
            <span className="visually-hidden"> by Game {game + 1}</span>
          </span>
        )}
        {first && <span className={lineClass}>{first}</span>}
        {second && <span className={lineClass}>{second}</span>}
      </button>

      <div className="lane__body">
        {items.length > 0 && (
          <div className="lane__lights" role="list" ref={list}>
            {pairs([...items.map(light), ...(hidden > 0 ? [more] : [])]).map((pair, row) => (
              <div key={row} className="lane__row" role="presentation" style={{ '--row': row } as CSSProperties}>
                {pair}
              </div>
            ))}
          </div>
        )}
        {!counted && (
          <div className="lane__note">
            <p>{recordNote(record, starter, planner.coverage)}</p>
            {onFill && (
              <button type="button" className="button lane__fill" onClick={onFill}>
                Add champions
              </button>
            )}
          </div>
        )}
      </div>

      {counted && (
        <div
          className={`lane__count ${ahead && hasAheadRow ? 'lane__count--ahead' : ''} ${isStill ? 'lane__count--still' : ''}`}
          style={{ '--later': games.length - 1 } as CSSProperties}
        >
          <ol className="lane__games" aria-label="Comfort picks to choose from in each game">
            {games.map((view, number) => {
              const next = preview?.games[number]
              const changes = next && next.options !== view.options
              // The wave starts at the game of the action and travels to the ones after it.
              const delay = (wave?.delay ?? 0) + 0.12 + STEP * Math.max(0, number - game)
              return (
                <li
                  key={number}
                  className={`lane__game lane__game--${(changes ? next : view).level} ${changes ? 'lane__game--preview' : ''} ${isMilder(changes ? next : view) ? 'lane__game--yours' : ''}`}
                  title={isMilder(view) ? yoursTitle(view) : undefined}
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
          {ahead && hasAheadRow && (
            <div className="lane__then">
              {ahead.some((one) => one !== null) && (
                <>
                  <span className="lane__then-name">{ahead.some((one) => one?.method === 'said') ? 'Said' : 'Ahead'}</span>
                  {ahead.map(
                    (one, number) =>
                      one !== null && (
                        <span key={number} style={{ gridColumn: number + 1 }}>
                          <span className="visually-hidden">
                            , {WORD[one.method]} in Game {number + 1}:{' '}
                          </span>
                          <i>{one.left}</i>
                        </span>
                      ),
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

const sameState = (a: LightState, b: LightState) =>
  a.kind === b.kind && (a.kind !== 'used' || b.kind !== 'used' || a.game === b.game)

const outsideState = ({ pickedBefore }: Runway): LightState =>
  pickedBefore === null ? { kind: 'picked' } : { kind: 'used', game: pickedBefore }

/** Runway outline, drawn for the near end at the bottom. The rival's block flips it. */
function Edges({ narrow, lean }: Perspective) {
  const left = narrow + lean
  const right = 100 - narrow + lean
  return (
    <>
      <path className="lane__surface" d={`M${left} 0H${right}L100 100H0Z`} />
      <path className="lane__edge" d={`M${left} 0L0 100M${right} 0L100 100`} />
      <path className="lane__centre" d={`M${50 + lean} 0L50 100`} />
    </>
  )
}
