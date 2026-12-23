import { useEffect, useRef } from 'react'
import type { GameRow, Objective, Pattern, Scout, Tendency } from '../../data/scout.ts'
import { countOf, halvesOf, rateOf, spreadOf, type Stage } from '../../engine/scout.ts'
import { countTally, type Tally } from '../../engine/selection.ts'
import type { Role } from '../../engine/types.ts'
import { date, percent, plural, ROLE_NAMES } from '../../ui/format.ts'
import { Copy, Term } from '../../ui/Term.tsx'
import {
  changeCopy,
  excludedCopy,
  leagueCopy,
  patternParts,
  spreadCopy,
  STAGES,
  type NameOf,
} from './copy.ts'
import type { BanToOpen } from './opening.ts'
import { RunwayLink } from './RunwayLink.tsx'
import { Season } from './Season.tsx'
import type { Subject } from './subject.ts'
import './EvidencePanel.css'

/** Games of the league by position in `Scout.selection`: when it happened, and when it did not. */
export interface SelectionAsked {
  tally: Tally
  title: string
  groups: readonly [happened: string, not: string]
}

/** What the coach asked to see: the games of a rate, or those of a stage of the series. */
export type Asked = { subject: Subject } & (
  | ({ kind: 'selection' } & SelectionAsked)
  | { kind: 'tendency'; tendency: Tendency }
  | { kind: 'objective'; objective: Objective }
  | { kind: 'stage'; index: number; stage: Stage }
)

interface Props {
  asked: Asked | null
  scout: Scout
  nameOf: NameOf
  onOpen: (ban: BanToOpen) => void
  onClose: () => void
}

/** The games behind a number, over the report. The browser keeps the focus inside and gives it back. */
export function EvidencePanel({ asked, onClose, ...rest }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (asked && !dialog.current!.open) dialog.current!.showModal()
  }, [asked])
  // A click outside closes it, as Escape and the button do.
  useEffect(() => {
    const element = dialog.current!
    const onClick = (event: MouseEvent) => event.target === element && element.close()
    element.addEventListener('click', onClick)
    return () => element.removeEventListener('click', onClick)
  }, [])

  return (
    <dialog
      ref={dialog}
      className={`proofs proofs--${asked?.subject.side ?? 'them'}`}
      aria-labelledby="proofs-title"
      onClose={onClose}
    >
      {asked && (
        <div className="proofs__body">
          <button
            type="button"
            className="proofs__close"
            aria-label="Close"
            onClick={() => dialog.current!.close()}
          >
            ×
          </button>
          {asked.kind === 'selection' ? (
            <SelectionGames asked={asked} scout={rest.scout} />
          ) : asked.kind === 'stage' ? (
            <StageGames index={asked.index} stage={asked.stage} subject={asked.subject} {...rest} />
          ) : asked.kind === 'tendency' ? (
            <RateGames
              entry={asked.tendency}
              pattern={asked.tendency}
              subject={asked.subject}
              {...rest}
            />
          ) : (
            <RateGames
              entry={asked.objective}
              pattern={{ kind: 'objective', subject: asked.objective.objective }}
              subject={asked.subject}
              {...rest}
            />
          )}
        </div>
      )}
    </dialog>
  )
}

type Content = Omit<Props, 'asked' | 'onClose'> & { subject: Subject }

function RateGames({
  entry,
  pattern,
  scout,
  subject,
  nameOf,
  onOpen,
}: Content & { entry: Tendency | Objective; pattern: Pattern }) {
  const { team, reader, readerIndex } = subject
  const count = countOf(entry)
  const halves = halvesOf(entry, team.firstHalf)
  const tendency = 'strength' in entry ? entry : null
  const ours = (opponent: number) => scout.opponents[opponent]!.lineup === readerIndex
  const groups = [
    { title: 'It happened', indexes: entry.seen },
    { title: 'It did not', indexes: entry.rest },
  ]

  return (
    <>
      <h2 id="proofs-title">
        <Copy parts={patternParts(pattern, nameOf)} />
      </h2>
      <p className="proofs__rate">
        <b>{percent(rateOf(count))}</b> {count[0]} of {plural(count[1], 'game')}
        <span>
          {leagueCopy(entry.league)}
        </span>
      </p>
      <p>{excludedCopy(pattern, count[1], team.games.length, nameOf)}</p>
      <Season entry={entry} firstHalf={team.firstHalf} />
      {tendency && (
        <>
          <table className="proofs__halves">
            <thead>
              <tr>
                <th scope="col">
                  <span className="visually-hidden">Team</span>
                </th>
                <th scope="col">First half</th>
                <th scope="col">Second half</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{team.name}</th>
                {halves.map((half, index) => (
                  <td key={index}>
                    {percent(rateOf(half))} of {half[1]}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">League</th>
                {tendency.leagueHalves.map((half, index) => (
                  <td key={index}>
                    {percent(rateOf(half))} of {half[1]}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          {tendency.change && (
            <p>
              <strong>{changeCopy(tendency.change)}.</strong> The halves are{' '}
              {scout.rule.changePoints} points apart or more.
            </p>
          )}
          <p>
            <Term id="interval">Likely range</Term>: {tendency.interval[0]}% to {tendency.interval[1]}%.
          </p>
        </>
      )}
      <p>{spreadCopy(spreadOf(entry, team.games, ours), count[0], reader.name)}</p>
      {pattern.kind === 'ban' && (
        <RunwayLink championId={pattern.subject} subject={subject} onOpen={onOpen} />
      )}
      {groups.map(({ title, indexes }) => (
        <section key={title} aria-label={title}>
          <h3>
            {title}: {plural(indexes.length, 'game')}
          </h3>
          <Games rows={indexes.map((index) => team.games[index]!)} {...{ scout, ours }} />
        </section>
      ))}
    </>
  )
}

/** Games of the league, whoever played them, with both sides and the first pick. */
function SelectionGames({ asked, scout }: { asked: SelectionAsked; scout: Scout }) {
  const { tally, title, groups } = asked
  const count = countTally(tally)
  const nameOf = (team: number) => scout.opponents[team]!.name
  return (
    <>
      <h2 id="proofs-title">{title}</h2>
      <p className="proofs__rate">
        <b>{percent(rateOf(count))}</b> {count[0]} of {plural(count[1], 'game')}
      </p>
      {[tally.seen, tally.rest].map((indexes, index) => (
        <section key={groups[index]} aria-label={groups[index]}>
          <h3>
            {groups[index]}: {plural(indexes.length, 'game')}
          </h3>
          <ul className="games-list games-list--league">
            {indexes.toReversed().map((at) => {
              const [day, blue, red, game, blueWon, blueFirst] = scout.selection[at]!
              return (
                <li key={at}>
                  <span>{date(day)}</span>
                  <span>
                    {nameOf(blue)} (blue), {nameOf(red)} (red)
                  </span>
                  <span>Game {game}</span>
                  <small>
                    {nameOf(blueWon ? blue : red)} won. {nameOf(blueFirst ? blue : red)} picked first.
                  </small>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </>
  )
}

function StageGames({ index, stage, scout, subject }: Content & { index: number; stage: Stage }) {
  const { team, readerIndex } = subject
  const { games, comfort, series } = stage
  const ours = (opponent: number) => scout.opponents[opponent]!.lineup === readerIndex
  const role = (name: Role | null) => (name ? ROLE_NAMES[name] : 'no record')
  return (
    <>
      <h2 id="proofs-title">
        {team.name}, {STAGES[index]}
      </h2>
      <p className="proofs__rate">
        <b>{percent(rateOf(comfort))}</b> {comfort[0]} of {comfort[1]} picks were{' '}
        <Term id="comfort">comfort picks</Term>
        <span>
          {leagueCopy(team.stages[index]!.leagueComfort, 'pick')}
        </span>
      </p>
      <p>
        {plural(games.length, 'game')} in {series} series. Players with few games in this data are left
        out of the picks, so a game can count fewer than five.
      </p>
      <section aria-label="Games">
        <h3>{plural(games.length, 'game')}</h3>
        <Games
          rows={games.map((game) => team.games[game]!)}
          {...{ scout, ours }}
          detail={(game) =>
            `${game[5]} of ${game[6]} comfort picks. First pick ${role(game[7])}, last pick ${role(game[8])}.`
          }
        />
      </section>
    </>
  )
}

interface GamesProps {
  rows: GameRow[]
  scout: Scout
  ours: (opponent: number) => boolean
  detail?: (game: GameRow) => string
}

/** Newest first. The games against our team carry its color and say so. */
function Games({ rows, scout, ours, detail }: GamesProps) {
  return (
    <ul className="games-list">
      {rows.toReversed().map((game) => {
        const [day, opponent, number, won, series] = game
        return (
          <li key={`${series}-${number}`} className={ours(opponent) ? 'games-list__us' : undefined}>
            <span>{date(day)}</span>
            <span>{scout.opponents[opponent]!.name}</span>
            <span>Game {number}</span>
            <span>{won ? 'Won' : 'Lost'}</span>
            {detail && <small>{detail(game)}</small>}
          </li>
        )
      })}
    </ul>
  )
}
