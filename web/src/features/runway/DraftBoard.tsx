import { useId, useRef, type CSSProperties, type ReactNode } from 'react'
import type { Conflict } from '../../engine/editing.ts'
import { slotsOf, TURNS } from '../../engine/draft.ts'
import { nextTurn, type GameDraft } from '../../engine/series.ts'
import { SIDES, type Lineups, type Side } from '../../engine/types.ts'
import { BanMark } from '../../ui/BanMark.tsx'
import { ChampionArt } from '../../ui/ChampionArt.tsx'
import { LightMark } from '../../ui/LightMark.tsx'
import { useDock } from '../../ui/useDock.ts'
import { isLongMessage, ROLE_NAMES } from './copy.ts'
import './DraftBoard.css'

interface Props {
  game: number
  draft: GameDraft
  lineups: Lineups
  conflicts: Conflict[]
  championName: (id: string) => string
  /** Turn chosen by the coach. */
  chosen?: number | null
  /** The turn that the draft waits for. Without one from outside, the one that the order gives. */
  next?: number | null
  dragging?: boolean
  over?: number | null
  onTurn: (slot: number) => void
  message: string | null
  /** Changes with each message, also when the words are the same: a screen reader reads only what is new. */
  messageId?: number
  /** What changes the draft. Without it, the board can only be read. */
  edit?: {
    /** Left out when who picked first is a fact. */
    onFirstPick?: (side: Side) => void
    /** "As played, May 24", where a real series says who picked first. */
    asPlayed?: string | null
    /** Where the app says whether the order matters. */
    more?: string
    onRemove: (slot: number) => void
    /** The draft goes on through picks only, in the whole series. */
    skipBans: boolean
    onSkipBans: () => void
    onReset: () => void
    /** How to go on once every turn is filled. */
    done: ReactNode
    search: ReactNode
  }
  /** What the opponent really did in an empty turn, and what keeps it out of this plan. */
  lostAt?: (slot: number) => { champion: string; why: string } | null
  /** What to know of a pick that the opponent often bans. */
  warningOf?: (championId: string) => string | null
  /** For a real draft: whether each pick was a comfort champion of who played it. */
  comfort?: ReadonlyMap<number, boolean>
  /** The turn that has just happened. */
  latest?: number | null
  /** Next to the title, in the place of the edit tools. */
  children?: ReactNode
}

/** Bans and picks in the four phases of the draft. Each phase takes the next ones in order. */
const PHASES = [
  { kind: 'ban', from: 0, to: 3 },
  { kind: 'pick', from: 0, to: 3 },
  { kind: 'ban', from: 3, to: 5 },
  { kind: 'pick', from: 3, to: 5 },
] as const

export function DraftBoard(props: Props) {
  const { game, draft, lineups, conflicts, championName, chosen = null, dragging, over = null } = props
  const { onTurn, message, messageId, edit, comfort, lostAt, warningOf, latest = null, children } = props
  const { next = nextTurn(draft) } = props
  const section = useRef<HTMLElement>(null)
  const firstPickId = useId()
  useDock(section)
  const empty = draft.slots.every((placement) => !placement)

  const turn = (side: Side, slot: number, index: number, starts: boolean) => {
    const { kind } = TURNS[slot]!
    const placement = draft.slots[slot]
    const conflict = conflicts.find((c) => c.game === game && c.slot === slot)
    const champion = placement && championName(placement.championId)
    const where = `Turn ${slot + 1}, ${lineups[side].name} ${kind}`
    const warning = placement && kind === 'pick' && side === 'us' ? (warningOf?.(placement.championId) ?? null) : null
    const lost = placement ? null : (lostAt?.(slot) ?? null)
    const isComfort = comfort?.get(slot)
    const said = isComfort === undefined ? '' : isComfort ? ', comfort pick' : ', not a comfort pick'
    // In the place of its number, so the name does not lose any room.
    const mark =
      warning && !conflict ? (
        <BanMark />
      ) : isComfort === undefined ? null : (
        <LightMark state={{ kind: 'picked' }} outside={!isComfort} />
      )
    const sign = mark ?? <span className="turn__number">{conflict ? '!' : lost ? '×' : slot + 1}</span>
    const classes = [
      'turn',
      `turn--${kind}`,
      starts && 'turn--starts',
      placement && 'turn--filled',
      lost && 'turn--lost',
      conflict && 'turn--conflict',
      slot === next && 'turn--next',
      slot === chosen && 'turn--chosen',
      slot === over && 'turn--over',
      slot === latest && 'turn--latest',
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
              ? `${where}: ${champion}${placement.role ? `, ${ROLE_NAMES[placement.role]}` : ''}${said}${warning ? `. ${warning}` : ''}${conflict ? `. Played in Game ${conflict.playedIn + 1}: no longer valid` : ''}`
              : `${where}: empty${slot === next ? ', next' : ''}${lost ? `. ${lost.why}` : ''}`
          }
          aria-pressed={edit ? slot === chosen : undefined}
          disabled={!edit && !placement}
          title={conflict ? `Played in Game ${conflict.playedIn + 1}: no longer valid` : (lost?.why ?? warning ?? undefined)}
          onClick={() => onTurn(slot)}
        >
          {champion && !conflict ? (
            <ChampionArt name={champion} size={22} mark={mark}>
              {sign}
            </ChampionArt>
          ) : (
            sign
          )}
          {champion && <span className="turn__champion">{champion}</span>}
          {placement?.role && (
            <span className="turn__role">
              {isComfort === undefined
                ? placement.role === 'support'
                  ? 'Supp'
                  : ROLE_NAMES[placement.role]
                : `${ROLE_NAMES[placement.role]}, ${isComfort ? 'comfort' : 'not comfort'}`}
            </span>
          )}
          {lost && <span className="turn__champion">{lost.champion}</span>}
          {!champion && slot === next && <span className="turn__role">Next</span>}
          {/* On a low screen, in the place of the line over the turns that says it. */}
          {!champion && edit && <span className="turn__kind">{kind === 'ban' ? 'Ban' : 'Pick'}</span>}
        </button>
        {champion && edit && (
          <button
            type="button"
            className="turn__remove"
            aria-label={`Remove ${champion} from Game ${game + 1}`}
            onClick={() => edit.onRemove(slot)}
          >
            ×
          </button>
        )}
      </div>
    )
  }

  return (
    <section
      ref={section}
      className={[
        'draft',
        dragging && 'draft--dragging',
        !edit && 'draft--played',
        edit?.skipBans && 'draft--no-bans',
        edit && (edit.done || isLongMessage(message)) && 'draft--tight',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-labelledby="draft-title"
    >
      <header className="draft__head">
        <h2 id="draft-title">
          <span className="draft__word">Draft, </span>Game {game + 1}
        </h2>
        {edit?.onFirstPick ? (
          // Not a fieldset: WebKit puts its legend in a line of its own, and Runway has no room for one more.
          <div className="first-pick" role="group" aria-labelledby={firstPickId}>
            <span id={firstPickId} className="first-pick__title">
              First pick
            </span>
            {SIDES.map((side) => (
              <button
                key={side}
                type="button"
                className={`first-pick__team first-pick__team--${side}`}
                aria-pressed={draft.firstPick === side}
                onClick={() => edit.onFirstPick!(side)}
              >
                {lineups[side].name}
              </button>
            ))}
            <span className={draft.firstPickAssumed ? 'first-pick__assumed' : 'first-pick__set'}>
              {draft.firstPickAssumed ? (
                <>
                  A guess<span className="first-pick__why">, so you can plan</span>.
                </>
              ) : (
                (edit.asPlayed ?? 'Set by you')
              )}
            </span>
            {edit.more && (
              <a className="first-pick__more" href={edit.more}>
                Does it matter?
              </a>
            )}
          </div>
        ) : (
          <p className="first-pick">
            First pick <strong>{lineups[draft.firstPick].name}</strong>
          </p>
        )}
        {edit && (
          <button
            type="button"
            className="chip draft__skip"
            aria-pressed={edit.skipBans}
            title="Next goes through picks only, in every game. Bans that are there stay."
            onClick={edit.onSkipBans}
          >
            Skip bans
          </button>
        )}
        {children}
        <p className="draft__message" role="status">
          {message && <span key={messageId}>{message}</span>}
        </p>
        {edit?.done}
        {edit?.search}
        {edit && (
          <button
            type="button"
            className="button button--small"
            aria-label="Reset game"
            disabled={empty}
            onClick={edit.onReset}
          >
            Reset<span className="draft__more"> game</span>
          </button>
        )}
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
