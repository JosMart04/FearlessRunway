import type { CSSProperties, ReactNode } from 'react'
import type { Conflict } from '../../engine/editing.ts'
import { slotsOf, TURNS } from '../../engine/draft.ts'
import { nextTurn, type GameDraft } from '../../engine/series.ts'
import { SIDES, type Lineups, type Side } from '../../engine/types.ts'
import { ROLE_NAMES } from './copy.ts'
import './DraftBoard.css'

interface Props {
  game: number
  draft: GameDraft
  lineups: Lineups
  conflicts: Conflict[]
  championName: (id: string) => string
  /** Turn chosen by the coach. Without one, the board points at the next empty turn. */
  chosen: number | null
  dragging: boolean
  over: number | null
  onFirstPick: (side: Side) => void
  onTurn: (slot: number) => void
  onRemove: (slot: number) => void
  onReset: () => void
  message: string | null
  search: ReactNode
}

/** Bans and picks in the four phases of the draft. Each phase takes the next ones in order. */
const PHASES = [
  { kind: 'ban', from: 0, to: 3 },
  { kind: 'pick', from: 0, to: 3 },
  { kind: 'ban', from: 3, to: 5 },
  { kind: 'pick', from: 3, to: 5 },
] as const

export function DraftBoard(props: Props) {
  const { game, draft, lineups, conflicts, championName, chosen, dragging, over } = props
  const { onFirstPick, onTurn, onRemove, onReset, message, search } = props
  const next = chosen ?? nextTurn(draft)
  const empty = draft.slots.every((placement) => !placement)

  const turn = (side: Side, slot: number, index: number, starts: boolean) => {
    const { kind } = TURNS[slot]!
    const placement = draft.slots[slot]
    const conflict = conflicts.find((c) => c.game === game && c.slot === slot)
    const champion = placement && championName(placement.championId)
    const where = `Turn ${slot + 1}, ${lineups[side].name} ${kind}`
    const classes = [
      'turn',
      `turn--${kind}`,
      starts && 'turn--starts',
      placement && 'turn--filled',
      conflict && 'turn--conflict',
      slot === next && 'turn--next',
      slot === chosen && 'turn--chosen',
      slot === over && 'turn--over',
    ]
    return (
      <div
        key={slot}
        className={classes.filter(Boolean).join(' ')}
        style={{ '--column': index + 1 } as CSSProperties}
        data-slot={slot}
      >
        <button
          type="button"
          className="turn__main"
          aria-label={
            champion
              ? `${where}: ${champion}${placement.role ? `, ${ROLE_NAMES[placement.role]}` : ''}${conflict ? `. Played in Game ${conflict.playedIn + 1}: no longer valid` : ''}`
              : `${where}: empty${slot === next ? ', next' : ''}`
          }
          aria-pressed={slot === chosen}
          title={conflict ? `Played in Game ${conflict.playedIn + 1}: no longer valid` : undefined}
          onClick={() => onTurn(slot)}
        >
          <span className="turn__number">{conflict ? '!' : slot + 1}</span>
          {champion && <span className="turn__champion">{champion}</span>}
          {placement?.role && (
            <span className="turn__role">
              {placement.role === 'support' ? 'Supp' : ROLE_NAMES[placement.role]}
            </span>
          )}
          {!champion && slot === next && <span className="turn__role">Next</span>}
        </button>
        {champion && (
          <button
            type="button"
            className="turn__remove"
            aria-label={`Remove ${champion} from Game ${game + 1}`}
            onClick={() => onRemove(slot)}
          >
            ×
          </button>
        )}
      </div>
    )
  }

  return (
    <section className={`draft ${dragging ? 'draft--dragging' : ''}`} aria-labelledby="draft-title">
      <header className="draft__head">
        <h2 id="draft-title">Draft, Game {game + 1}</h2>
        <fieldset className="first-pick">
          <legend>First pick</legend>
          {SIDES.map((side) => (
            <button
              key={side}
              type="button"
              className={`first-pick__team first-pick__team--${side}`}
              aria-pressed={draft.firstPick === side}
              onClick={() => onFirstPick(side)}
            >
              {lineups[side].name}
            </button>
          ))}
          <span className={draft.firstPickAssumed ? 'first-pick__assumed' : 'first-pick__set'}>
            {draft.firstPickAssumed ? 'Assumed: it alternates. Choose to set it.' : 'Set by you'}
          </span>
          <a className="first-pick__more" href="#first-selection">
            Does it matter?
          </a>
        </fieldset>
        <p className="draft__message" role="status">
          {message}
        </p>
        {search}
        <button type="button" className="button button--small" disabled={empty} onClick={onReset}>
          Reset game
        </button>
      </header>

      <div className="draft__board">
        <div className="draft__phases" aria-hidden="true">
          <span />
          {PHASES.map(({ kind, from, to }) => (
            <span key={`${kind}${from}`} style={{ gridColumn: `span ${to - from}` }}>
              {kind === 'ban' ? 'Bans' : 'Picks'}
            </span>
          ))}
        </div>
        {(['them', 'us'] as const).map((side) => (
          <div
            key={side}
            role="group"
            className={`draft__team draft__team--${side}`}
            aria-label={`${lineups[side].name} draft`}
          >
            <span className="draft__name">{lineups[side].name}</span>
            {PHASES.flatMap(({ kind, from, to }) =>
              slotsOf(kind, side, draft.firstPick)
                .slice(from, to)
                .map((slot, index) => turn(side, slot, from + index, index === 0)),
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
