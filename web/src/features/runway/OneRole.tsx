import { useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import * as m from 'motion/react-m'
import type { Dataset } from '../../data/load.ts'
import type { Planner } from '../../data/planner.ts'
import {
  GROUPS,
  oneRole,
  type Answer,
  type Column,
  type GroupId,
  type OneRole as Drawn,
} from '../../engine/one-role.ts'
import { recordOf, starterOf, type Runway } from '../../engine/runway.ts'
import { createSeries, type Series } from '../../engine/series.ts'
import type { Lineups, Role } from '../../engine/types.ts'
import { ChampionArt } from '../../ui/ChampionArt.tsx'
import { missingCopy } from '../../ui/coverage.ts'
import { useMatch } from '../../ui/useMatch.ts'
import { useWidth } from '../../ui/useWidth.ts'
import { roomsOf, saidOf, USUAL_ROOM } from './answer-room.ts'
import { CellMark, type Kind } from './CellMark.tsx'
import { Changing } from './Changing.tsx'
import { LEVEL_NAMES } from './copy.ts'
import {
  askedCopy,
  cellName,
  columnCopy,
  comfortCopy,
  evidenceCopy,
  footCopy,
  GAMES_COPY,
  groupCopy,
  isNobodyKnown,
  NOBODY_KNOWS,
  onceCopy,
  rowCopy,
  sampleCopy,
  sharedCopy,
  spentCopy,
  unknownRowCopy,
  whyCopy,
} from './one-role-copy.ts'
import { layoutOf } from './one-role-layout.ts'
import { byStarters } from './practice-copy.ts'
import type { NameOfPick } from './real-copy.ts'
import { TheirGames } from './TheirGames.tsx'
import { useUnlit } from './useUnlit.ts'
import { rowDelay, type Pace } from './wave.ts'
import './OneRole.css'

interface Props {
  role: Role
  series: Series
  lineups: Lineups
  planner: Planner
  championName: (id: string) => string
  who: NameOfPick
  loadOwnGames: Dataset['loadOwnGames']
  /** With nothing planned, the series that the button would load: the columns are already in its order. */
  orderBy?: Series
  /** It is not known yet which series that would be. */
  isUndecided: boolean
  isBlank: boolean
  /** A whole series is going out: what sums it up waits for the last game. */
  isSettling: boolean
  /** The plan before the last action, while its lights change. */
  before: { id: number; series: Series; lineups: Lineups; who: NameOfPick; pace: Pace } | null
  pressed: string | null
  onPress: (championId: string | null) => void
  /** Opens the pool of our player, where nobody knows what they take. */
  onAdd: () => void
  /** What the staff says of an unlit champion. The same answer again takes it back. */
  onAnswer: (championId: string, answer: Answer) => void
  /** Why no more champions can be turned on. Null when they can. */
  full: string | null
  /** What has just happened. It is the only place that says it while the draft is not on the screen. */
  message: { text: string; id: number } | null
}

/** Columns that keep the place of the unlit champions while their games are on the way. */
const EXPECTED = 6
/** Columns that a side without a record takes, for the sentence that goes there. */
const EMPTY = 3
const kindOf = ({ unlit, answer }: Column): Kind => answer ?? (unlit ? 'unlit' : 'lamp')

/**
 * Both players of one role, in every game at once. A column is a champion and goes dark from the first game to the
 * last, and the number of each row is how many of its lamps are lit for our player. On a phone it lies down.
 */
export function OneRole(props: Props) {
  const { role, series, lineups, planner, championName, who, loadOwnGames, orderBy, isUndecided, isBlank, isSettling, before } = props
  const { pressed, onPress, onAdd, onAnswer, full, message } = props
  const isWide = useMatch('(width >= 1240px)')
  const ours = starterOf(lineups, 'us', role)
  const theirs = starterOf(lineups, 'them', role)
  const { unlit, once, isWaiting, hasFailed, retry } = useUnlit(ours, planner, loadOwnGames)

  const names = useMemo(() => new Map(planner.champions.map(({ id, name }) => [id, name])), [planner])
  const nameOf = useMemo(() => (id: string) => names.get(id) ?? id, [names])
  const view = useMemo(
    () => oneRole({ series, lineups, role, unlit, nameOf, orderBy }),
    [series, lineups, role, unlit, nameOf, orderBy],
  )
  /** The same champions as they were, by name: the columns never move while they change. */
  const was = useMemo(() => {
    if (!before) return null
    const old = oneRole({ series: before.series, lineups: before.lineups, role, unlit, nameOf })
    return { ...old, columns: new Map(GROUPS.flatMap((id) => old.groups[id]).map((one) => [one.championId, one])) }
  }, [before, role, unlit, nameOf])

  /** With the lights that wait for an answer comes the place of what there is to say of each. */
  const rooms = useMemo(() => {
    if (unlit.length === 0) return isWaiting ? [USUAL_ROOM] : []
    const blank = { series: createSeries(series.format), who: byStarters(lineups) }
    const plans = [blank, orderBy ? { series: orderBy, who: blank.who } : { series, who }]
    return roomsOf({ unlit, plans, lineups, role, planner, championName: nameOf })
  }, [isWaiting, unlit, series, orderBy, who, lineups, role, planner, nameOf])

  /** Nothing lights the runway of this side: in the place of its champions goes why, and what can be done. */
  const nobody = { us: isNobodyKnown(ours), them: isNobodyKnown(theirs) }
  /** It keeps that place while all that the staff has said is in the box: the columns do not move for an answer. */
  const isEmpty = {
    us: nobody.us || (view.groups.both.length + view.groups.us.length === 0 && view.groups.unlit.some(({ answer }) => answer !== null)),
    them: nobody.them,
  }
  const hasPlace = (id: GroupId) =>
    view.groups[id].length > 0 ||
    (id === 'unlit' && (isWaiting || hasFailed)) ||
    ((id === 'us' || id === 'them') && isEmpty[id])
  const shown = (isWide ? GROUPS : (['both', 'us', 'unlit', 'yours', 'them'] as const)).filter(hasPlace)
  const namesOf = (id: GroupId) => view.groups[id].map(({ championId }) => nameOf(championId))
  /** How many columns a group takes: the ones of its champions, or the ones that what goes in their place needs. */
  const count = (id: GroupId) => view.groups[id].length || (!shown.includes(id) ? 0 : id === 'unlit' ? EXPECTED : EMPTY)

  const width = useWidth()
  const layout = layoutOf({
    width,
    left: shown.filter((id) => id !== 'unlit').flatMap((id) => (view.groups[id].length > 0 ? namesOf(id) : ['', '', ''])),
    right: shown.includes('unlit') ? (view.groups.unlit.length > 0 ? namesOf('unlit') : Array.from({ length: EXPECTED }, () => '')) : [],
  })
  /** With too many, the last of the opponent wait: every number still counts them all. */
  const over = isWide ? Math.min(layout.over, Math.max(0, view.groups.them.length - 1)) : 0
  const drawn = (id: GroupId) => (id === 'them' && over > 0 ? view.groups.them.slice(0, -over) : view.groups[id])
  const left = Math.max(1, shown.filter((id) => id !== 'unlit').reduce((sum, id) => sum + count(id), 0) - over)
  const starts = new Map<GroupId, number>()
  let next = 2
  for (const id of shown) {
    if (id === 'unlit') next = left + 4
    starts.set(id, next)
    next += count(id) - (id === 'them' ? over : 0)
  }

  /** One stop of the keyboard for all the champions: the arrows go from one to another. */
  const [stop, setStop] = useState<string | null>(null)
  const order = shown.flatMap(drawn).map(({ championId }) => championId)
  const stopAt = stop !== null && order.includes(stop) ? stop : pressed !== null && order.includes(pressed) ? pressed : order[0]
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const at = order.indexOf(event.currentTarget.dataset.champion!)
    const [back, on] = isWide ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
    const to = { [back!]: at - 1, [on!]: at + 1, Home: 0, End: order.length - 1 }[event.key]
    if (to === undefined) return
    // The arrows would move the page too.
    event.preventDefault()
    const target = order[Math.min(Math.max(to, 0), order.length - 1)]!
    document.querySelector<HTMLElement>(`.column[data-champion="${CSS.escape(target)}"]`)?.focus()
  }

  const [gamesOf, setGamesOf] = useState<string | null>(null)
  const seeGames = (championId: string) => (
    <button type="button" className="link" aria-label={`${GAMES_COPY}: ${championName(championId)}`} onClick={() => setGamesOf(championId)}>
      {GAMES_COPY}
    </button>
  )
  /** Without a record, what the staff is writing raises no alert here: it waits until they go back. */
  const levelOf = ({ level }: Runway) => (recordOf(ours) === 'known' ? level : 'unknown')

  const chosen = GROUPS.flatMap((id) => view.groups[id]).find(({ championId }) => championId === pressed) ?? null
  const length = series.games.length

  const column = (one: Column, place: number, id: GroupId) => {
    const name = championName(one.championId)
    const old = was?.columns.get(one.championId)
    const foot = one.unlit && footCopy(one.unlit)
    return (
      <button
        key={one.championId}
        type="button"
        className={`column column--${id} ${one.unlit && !one.answer ? 'column--dark' : ''}`}
        style={{ '--at': place } as CSSProperties}
        data-champion={one.championId}
        aria-pressed={pressed === one.championId}
        tabIndex={one.championId === stopAt ? 0 : -1}
        onFocus={() => setStop(one.championId)}
        onKeyDown={onKeyDown}
        aria-label={columnCopy(one, name, series, lineups, role, who)}
        onClick={() => onPress(pressed === one.championId ? null : one.championId)}
      >
        <span className="column__head">
          <ChampionArt name={name} size={28} />
          <span className="column__name">
            {name}
            {!isWide && foot && (
              <small>
                <span>
                  {foot.count} {foot.unit},
                </span>{' '}
                <span>{foot.last}</span>
              </small>
            )}
          </span>
        </span>
        {one.cells.map((cell, game) => {
          const earlier = one.cells[game - 1]
          const joins = earlier && (earlier.kind === 'open' || earlier.kind === 'banned') && cell.kind !== 'gone'
          return (
            <span
              key={game}
              className={`column__cell ${joins ? 'column__cell--joins' : ''} ${joins && earlier.kind === 'banned' ? 'column__cell--after-ban' : ''}`}
              style={{ '--game': game, '--wait': `${before ? rowDelay(before.pace, game) : 0}s` } as CSSProperties}
            >
              <CellMark
                key={before?.id}
                cell={cell}
                kind={kindOf(one)}
                name={cellName(cell, game, { side: one.side, role }, lineups, who)}
                was={
                  old && before
                    ? { cell: old.cells[game]!, kind: kindOf(old), name: cellName(old.cells[game]!, game, { side: old.side, role }, before.lineups, before.who) }
                    : undefined
                }
                delay={before ? rowDelay(before.pace, game) : 0}
              />
            </span>
          )
        })}
        {isWide && foot && (
          <span className="column__foot">
            <b>
              {foot.count}
              <span className="column__unit"> {foot.unit}</span>
            </b>
            <span className="column__last">{foot.last}</span>
            {one.games.them !== null && <em>{theirs.player} too</em>}
          </span>
        )}
      </button>
    )
  }

  const answer = (
    <div className="answer-box" key="answer">
      {isWide && rooms.map((one, index) => <Room key={index} {...one} />)}
      {chosen?.unlit ? (
        <Answered
          {...{ chosen, championName, full, onAnswer }}
          effect={saidOf(chosen.championId, chosen.answer, { series, who }, lineups, role, championName(chosen.championId))}
          evidence={
            <>
              {evidenceCopy(chosen.unlit, ours, theirs, planner)} {seeGames(chosen.championId)}
            </>
          }
        />
      ) : hasFailed ? (
        <p role="alert">
          The games of {ours.player} could not be loaded, so nobody can say what is unlit.{' '}
          <button type="button" className="link" onClick={retry}>
            Try again
          </button>
        </p>
      ) : isWaiting ? (
        <p>Reading the games of {ours.player}…</p>
      ) : (
        <div>
          <p className="answer-box__nobody">{NOBODY_KNOWS}</p>
          {once.length > 0 && <p>{onceCopy(once.map(championName), ours, planner)}</p>}
        </div>
      )}
    </div>
  )

  const hasBox = shown.includes('unlit')
  return (
    <main
      className={`role ${isWaiting || isUndecided ? 'role--waiting' : ''} ${hasBox ? 'role--box' : ''} ${layout.isLeftTight ? 'role--tight' : ''} ${layout.isRightTight ? 'role--tight-box' : ''}`}
      style={{ '--left': left, '--right': hasBox ? count('unlit') : 0, '--all': left + (hasBox ? count('unlit') : 0), '--games': length } as CSSProperties}
    >
      <div className="role__bed" aria-hidden="true" />
      {hasBox && isWide && <div className="role__frame" aria-hidden="true" />}
      {series.games.map((_, game) => (
        <p key={game} className="role__game" style={{ '--game': game } as CSSProperties}>
          Game {game + 1}
          <Outside {...{ view, game, championName, who, role }} />
        </p>
      ))}

      <ol className="role__numbers" aria-label={`Options of ${ours.player ?? 'our player'} in each game`}>
        <li className="role__who" aria-hidden="true">
          <strong>{ours.player ?? 'Open spot'}</strong>
          <span>{isBlank ? 'options' : 'options at pick'}</span>
        </li>
        {view.rows.map(({ game, runway, answered }) => {
          const old = was?.rows[game]?.runway
          const delay = before ? rowDelay(before.pace, game) : 0
          const now = levelOf(runway)
          const level = LEVEL_NAMES[now]
          if (nobody.us) {
            return (
              <li key={game} className="role__number role__number--unknown" style={{ '--game': game } as CSSProperties} data-label={game + 1}>
                <span className="visually-hidden">{unknownRowCopy(game)}</span>
                <b aria-hidden="true">–</b>
              </li>
            )
          }
          return (
            <li
              key={game}
              className={`role__number role__number--${now}`}
              style={{ '--game': game, transitionDelay: `${delay + (before ? 0.12 : 0)}s` } as CSSProperties}
              data-label={game + 1}
            >
              <span className="visually-hidden">{rowCopy({ options: runway.options, level: now }, game)}</span>
              <b aria-hidden="true">
                <Changing key={before?.id} value={runway.options} was={old?.options} delay={delay} />
              </b>
              {level && (
                <m.small
                  key={`${before?.id} ${level}`}
                  aria-hidden="true"
                  initial={{ opacity: old && LEVEL_NAMES[levelOf(old)] !== level ? 0 : 1 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2, delay: delay + 0.12 }}
                >
                  {level}
                </m.small>
              )}
              {answered > 0 && (
                <m.i
                  key={`plus ${answered}`}
                  aria-hidden="true"
                  initial={{ opacity: before ? 0 : 1 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2, delay: delay + 0.2 }}
                >
                  +{answered}
                </m.i>
              )}
            </li>
          )
        })}
      </ol>

      {shown.map((id) => {
        const start = starts.get(id)!
        if (id !== 'unlit' && view.groups[id].length === 0) {
          const side = id === 'us' ? 'us' : 'them'
          const starter = side === 'us' ? ours : theirs
          return (
            <section
              key={id}
              className={`role__group role__group--${side}`}
              aria-labelledby={`role-${id}`}
              style={{ '--start': start, '--span': EMPTY } as CSSProperties}
            >
              <header className="role__title">
                {isWide && <span className="role__team">{lineups[side].name}</span>}
                <h2 id={`role-${id}`}>{starter.player ?? 'Open spot'}</h2>
              </header>
              <div className="role__nobody">
                {/* Of ours, the headline says why. */}
                <p>{side === 'us' ? NOBODY_KNOWS : whyCopy(starter, planner)}</p>
                {side === 'us' && (
                  <button type="button" className="button" onClick={onAdd}>
                    Add champions
                  </button>
                )}
              </div>
            </section>
          )
        }
        const title = groupCopy(id, ours, theirs)
        const columns = drawn(id).map((one, index) => column(one, start + index, id))
        const at = columns.findIndex((_, index) => view.groups[id][index]!.championId === pressed)
        return (
          <div
            key={id}
            role="group"
            className={`role__group role__group--${id}`}
            aria-labelledby={`role-${id}`}
            style={{ '--start': start, '--span': count(id) - (id === 'them' ? over : 0) } as CSSProperties}
          >
            <header className={`role__title ${count(id) < 2 ? 'role__title--narrow' : ''}`}>
              {isWide && (id === 'them' || id === 'us') && <span className="role__team">{lineups[id].name}</span>}
              <h2 id={`role-${id}`}>
                {title}
                {id === 'them' && over > 0 && <small> and {over} more</small>}
              </h2>
              {id === 'unlit' && <p>{askedCopy(planner)}</p>}
            </header>
            {/* On a phone the answer goes right under the champion that it is about. */}
            {id === 'unlit' && !isWide ? [...columns.slice(0, at + 1), at >= 0 && answer, ...columns.slice(at + 1), at < 0 && answer] : columns}
          </div>
        )
      })}

      {hasBox && isWide && answer}

      <div className="role__under">
        <p className="role__shared">
          <strong>{sharedCopy(view, ours, theirs, lineups.them.name)}</strong> {!isSettling && spentCopy(view, ours, who)}
        </p>
        <p className="role__said" role="status">
          {(message ?? (chosen && !chosen.unlit)) && (
            <span key={message?.id ?? pressed}>
              {message?.text ?? (
                <>
                  {comfortCopy(chosen!, championName(chosen!.championId), series, lineups, role, who)} {seeGames(chosen!.championId)}
                </>
              )}
            </span>
          )}
        </p>
        <Key />
        <p>{sampleCopy(ours, planner)}</p>
        <p>{missingCopy(planner.coverage)}</p>
      </div>
      {gamesOf !== null && (
        <TheirGames
          championId={gamesOf}
          name={championName(gamesOf)}
          {...{ role, lineups, planner, loadOwnGames }}
          onClose={() => setGamesOf(null)}
        />
      )}
    </main>
  )
}

interface AnsweredProps {
  chosen: Column
  championName: (id: string) => string
  effect: string
  evidence: ReactNode
  full: string | null
  onAnswer: Props['onAnswer']
}

/** The question of the staff on one champion. Its two answers go first: what they change and why, under them. */
function Answered({ chosen: { championId, answer }, championName, effect, evidence, full, onAnswer }: AnsweredProps) {
  const name = championName(championId)
  const button = (says: Exclude<Answer, null>, label: string) => (
    <button
      type="button"
      className={`button ${answer === says ? 'button--main' : ''}`}
      aria-pressed={answer === says}
      aria-label={`${label}: ${name}`}
      // Changing an answer is not one more champion: it is always possible.
      disabled={full !== null && answer === null}
      onClick={() => onAnswer(championId, answer === says ? null : says)}
    >
      {answer === says && <span aria-hidden="true">✓ </span>}
      {label}
    </button>
  )
  return (
    <section aria-label={name}>
      <h3>
        <ChampionArt name={name} size={22} /> {name}
      </h3>
      <div className="answer-box__actions">
        {button('added', 'Still has it')}
        {button('practice', 'To practice')}
      </div>
      {/* With no room for one more, what it would change is not a choice, and why not is. */}
      <p className="answer-box__effect">{answer === null && full !== null ? full : effect}</p>
      <p>{evidence}</p>
    </section>
  )
}

/**
 * The place of one answer, and nothing to read, hear or press: its words are drawn by the style sheet. The box is as
 * high as the highest of them.
 */
const Room = ({ effect, evidence }: { effect: string; evidence: string }) => (
  <div className="answer-box__room" aria-hidden="true">
    <h3>&nbsp;</h3>
    <div className="answer-box__actions">
      <span className="button">&nbsp;</span>
    </div>
    <p data-says={effect} />
    <p data-says={evidence} />
  </div>
)

interface OutsideProps {
  view: Drawn
  game: number
  championName: (id: string) => string
  who: NameOfPick
  role: Role
}

/** A pick from outside every column. It has no lamp and it does not count, but it is in the plan. */
const Outside = ({ view, game, championName, who, role }: OutsideProps) =>
  (['them', 'us'] as const).map((side) => {
    const picked = view.rows[game]!.outside[side]
    return (
      picked && (
        <small key={side} className={`role__outside role__outside--${side}`}>
          {who(game, side, role).replace(/'s \w+$/, '')} picks {championName(picked)}
        </small>
      )
    )
  })

const KEYS: [cell: Parameters<typeof CellMark>[0]['cell'], means: string][] = [
  [{ kind: 'open', counts: true }, 'Open at the turn: it counts'],
  [{ kind: 'own', counts: true }, 'Picked by that player'],
  [{ kind: 'taken', side: 'them', role: 'mid', counts: true }, 'By somebody else'],
  [{ kind: 'banned', side: 'them', counts: false }, 'Banned, that game only'],
  [{ kind: 'gone', game: 0, counts: false }, 'Gone for both teams'],
]

/** What each shape is. The names on the drawing say the rest. */
const Key = () => (
  <ul className="role__key">
    {KEYS.map(([cell, means]) => (
      <li key={means}>
        <CellMark cell={cell} kind="lamp" name={null} /> {means}
      </li>
    ))}
  </ul>
)
