import { useEffect, useMemo, useRef } from 'react'
import type { Count, Scout } from '../../data/scout.ts'
import { rateOf } from '../../engine/scout.ts'
import {
  CHOICES,
  countTally,
  firstPickChanged,
  leagueEdge,
  loserPickedFirst,
  sideChanges,
  teamSelection,
  wilson,
  winnerOnBlue,
  type PlaceId,
  type Tally,
} from '../../engine/selection.ts'
import { number, percent, plural } from '../../ui/format.ts'
import { Term } from '../../ui/Term.tsx'
import type { SelectionAsked } from './EvidencePanel.tsx'
import { Fold } from './Fold.tsx'
import { edgeCopy, teamEdgeCopy } from './selection-copy.ts'
import type { Subject } from './subject.ts'
import './FirstSelection.css'

type OnEvidence = (asked: SelectionAsked) => void

/** A rate, the games behind it one click away, and how far it can be trusted. */
function Rate({ tally, title, groups, onEvidence }: SelectionAsked & { onEvidence: OnEvidence }) {
  const count = countTally(tally)
  if (count[1] === 0) return <span className="rate rate--none">No games</span>
  const [low, high] = wilson(count)
  return (
    <span className="rate">
      <b>{percent(rateOf(count))}</b>
      <span>
        <button
          type="button"
          className="proof"
          aria-label={`${count[0]} of ${count[1]}, see these games`}
          onClick={() => onEvidence({ tally, title, groups })}
        >
          {number(count[0])}
        </button>{' '}
        of {number(count[1])}
      </span>
      <Range count={count} />
      <small>
        {percent(low)} to {percent(high)}
      </small>
    </span>
  )
}

/** The likely range as a bar with the rate on it, against the line of one half. */
function Range({ count }: { count: Count }) {
  const [low, high] = wilson(count)
  return (
    <span className="range" aria-hidden="true">
      <i style={{ left: `${low * 100}%`, right: `${(1 - high) * 100}%` }} />
      <b style={{ left: `${rateOf(count) * 100}%` }} />
    </span>
  )
}

const WINS = {
  side: { title: 'Blue side wins', groups: ['Blue won', 'Red won'] },
  order: { title: 'First pick wins', groups: ['The first pick won', 'The second pick won'] },
} as const
const ROWS = [
  { id: 'all', name: 'All games' },
  { id: 'first', name: 'Game 1 only' },
  { id: 'changed', name: 'Series where it changed' },
] as const

interface Props {
  scout: Scout
  subject: Subject
  onEvidence: OnEvidence
}

const QUESTION = 'First Selection: the side or the draft order?'
const LINK = '#first-selection'

/**
 * One line while nothing is clear, for the league and for the team. The link of Runway opens it, because
 * it is also where the app says that the first pick is a guess.
 */
export function FirstSelectionPart(props: Props) {
  const { scout, subject } = props
  const isClear = useMemo(() => {
    const { selection, opponents } = scout
    const team = opponents.findIndex(({ lineup }) => lineup === subject.teamIndex)
    const own = team < 0 ? null : teamSelection(selection, team).edge
    return CHOICES.some((choice) => leagueEdge(selection, choice).edge !== 0 || (own && own[choice] !== 0))
  }, [scout, subject.teamIndex])
  if (isClear) return <FirstSelection {...props} />
  const { name } = subject.team
  return (
    <Fold
      title="First Selection: no clear edge in the side or the draft order."
      detail={`${plural(scout.selection.length, 'game')} of the ${scout.league}, all together and those of ${name} alone. Also why the first pick in Runway is a guess.`}
      action="Open the numbers"
      startsOpen={window.location.hash === LINK}
    >
      {() => <FirstSelection {...props} isInside />}
    </Fold>
  )
}

/** What the season can say of choosing the side or the draft order, and what it cannot. */
export function FirstSelection({ scout, subject, onEvidence, isInside = false }: Props & { isInside?: boolean }) {
  const { selection, league } = scout
  const section = useRef<HTMLElement>(null)
  // The link of Runway leads here. After the screen has settled at its top.
  useEffect(() => {
    if (window.location.hash !== LINK) return
    const top = () => section.current?.closest('.fold') ?? section.current
    const frame = requestAnimationFrame(() => top()?.scrollIntoView({ block: 'start' }))
    return () => cancelAnimationFrame(frame)
  }, [])

  const { edges, next, changes, changed, toLoser } = useMemo(
    () => ({
      edges: { side: leagueEdge(selection, 'side'), order: leagueEdge(selection, 'order') },
      next: winnerOnBlue(selection),
      changes: sideChanges(selection),
      changed: firstPickChanged(selection),
      toLoser: loserPickedFirst(selection),
    }),
    [selection],
  )
  const [onBlue, after] = countTally(next)
  /** A count of the paragraph, with its games one click away. */
  const proof = (tally: Tally, title: string, groups: readonly [string, string]) => {
    const [times, total] = countTally(tally)
    return (
      <>
        <button
          type="button"
          className="proof"
          aria-label={`${times} of ${total}, see these games`}
          onClick={() => onEvidence({ tally, title, groups })}
        >
          {times}
        </button>{' '}
        of {total}
      </>
    )
  }

  return (
    <section ref={section} id="first-selection" className={`choice ${isInside ? '' : 'part'}`} aria-label={QUESTION}>
      {!isInside && (
        <>
          <h2 className="question__title">{QUESTION}</h2>
          <p className="answer">{edgeCopy({ side: edges.side.edge, order: edges.order.edge })}</p>
        </>
      )}
      <p className="sample">
        <strong>No clear edge</strong> means that these games are not enough to see one. It does not mean
        that the choice makes no difference.
      </p>
      {after > 0 && (
        <p className="choice__guess">
          <strong>The first pick in Runway is a guess.</strong> It goes to one team and then to the other, only so
          that a series can be planned, and it is not how it went: in the {league}, the first pick changed teams in{' '}
          {proof(changed, 'The first pick changed teams', ['It changed', 'It did not'])} games after Game 1, and the
          team that lost the game before had it in{' '}
          {proof(toLoser, 'First pick for the team that lost the game before', ['The one that lost', 'The one that won'])}
          . Choose who picks first in each game when you know it.
        </p>
      )}
      <p className="choice__rule">
        Before a game, one team chooses its side or the draft order, and the other team gets the choice
        that is left. The data does not say who chose, or what: only the side and the order each team
        ended up with.
      </p>

      <div className="choice__tables">
        <div>
          <h3 className="choice__title">The whole league, {league}</h3>
          <table className="choice__league">
            <thead>
              <tr>
                <th scope="col">
                  <span className="visually-hidden">Games</span>
                </th>
                {CHOICES.map((choice) => (
                  <th key={choice} scope="col">
                    {WINS[choice].title}
                  </th>
                ))}
              </tr>
            </thead>
            {ROWS.map(({ id, name }) => (
              <tbody key={id}>
                <tr>
                  <th scope="row">
                    {name}
                    {id === 'changed' && (
                      <small>
                        {edges.side.changedSeries} changed sides, {edges.order.changedSeries} the order
                      </small>
                    )}
                  </th>
                  {CHOICES.map((choice) => (
                    <td key={choice} data-label={WINS[choice].title}>
                      <Rate
                        tally={edges[choice][id]}
                        title={`${WINS[choice].title}: ${name.toLowerCase()}`}
                        groups={WINS[choice].groups}
                        onEvidence={onEvidence}
                      />
                    </td>
                  ))}
                </tr>
                {id === 'all' && after > 0 && (
                  <tr className="choice__fact">
                    <td colSpan={3}>
                      The team that won the previous game was on blue{' '}
                      <button
                        type="button"
                        className="proof"
                        aria-label={`${onBlue} of ${after}, see these games`}
                        onClick={() =>
                          onEvidence({
                            tally: next,
                            title: 'On blue after winning the previous game',
                            groups: ['On blue', 'On red'],
                          })
                        }
                      >
                        {onBlue}
                      </button>{' '}
                      of {after} times ({percent(onBlue / after)}).
                    </td>
                  </tr>
                )}
              </tbody>
            ))}
          </table>
          <p className="choice__note">
            The bar is the <Term id="interval">likely range</Term>, and the line is one half. Sides changed{' '}
            {changes.lost[0]} of {changes.lost[1]} times after blue lost, and {changes.won[0]} of{' '}
            {changes.won[1]} after it won: the last row starts with more games that blue lost.
          </p>
        </div>
        <TeamPlaces {...{ scout, subject, onEvidence }} />
      </div>
    </section>
  )
}

const GROUPS: { title: string; places: { id: PlaceId; name: string }[] }[] = [
  {
    title: 'By side',
    places: [
      { id: 'blue', name: 'On blue' },
      { id: 'red', name: 'On red' },
    ],
  },
  {
    title: 'By draft order',
    places: [
      { id: 'first', name: 'Picking first' },
      { id: 'second', name: 'Picking second' },
    ],
  },
  {
    title: 'Both together',
    places: [
      { id: 'blue-first', name: 'Blue, first' },
      { id: 'blue-second', name: 'Blue, second' },
      { id: 'red-first', name: 'Red, first' },
      { id: 'red-second', name: 'Red, second' },
    ],
  },
]
const GAME_1: (typeof GROUPS)[number] = {
  title: 'Game 1 only',
  places: [
    { id: 'game1-blue', name: 'On blue' },
    { id: 'game1-red', name: 'On red' },
    { id: 'game1-first', name: 'Picking first' },
    { id: 'game1-second', name: 'Picking second' },
  ],
}

/** Where one team ended up, and what it won there, next to the league in the same place. */
export function TeamPlaces({ scout, subject, onEvidence }: Props) {
  const { team, teamIndex, side } = subject
  const report = useMemo(() => {
    const index = scout.opponents.findIndex(({ lineup }) => lineup === teamIndex)
    return index < 0 ? null : teamSelection(scout.selection, index)
  }, [scout, teamIndex])
  if (!report || report.games === 0) {
    return (
      <div>
        <h3 className="choice__title">{team.name}</h3>
        <p className="choice__note">It has no {scout.league} games as a team.</p>
      </div>
    )
  }
  const { games, places, edge } = report
  const share = (tally: Tally) => {
    const [, total] = countTally(tally)
    return `${percent(total / games)} of its games`
  }
  const table = ({ title, places: rows }: (typeof GROUPS)[number]) => (
    <tbody key={title}>
      <tr className="choice__group">
        <th colSpan={3} scope="rowgroup">
          {title}
        </th>
      </tr>
      {rows.map(({ id, name }) => {
        const { won, league } = places[id]
        return (
          <tr key={id}>
            <th scope="row">
              {name}
              {title !== GAME_1.title && <small>{share(won)}</small>}
            </th>
            <td data-label="Won">
              <Rate
                tally={won}
                title={`${team.name}: ${title === GAME_1.title ? 'Game 1, ' : ''}${name.toLowerCase()}`}
                groups={['Won', 'Lost']}
                onEvidence={onEvidence}
              />
            </td>
            <td data-label="League" className="choice__base">
              {league[1] === 0 ? 'No games' : `${percent(rateOf(league))} of ${number(league[1])}`}
            </td>
          </tr>
        )
      })}
    </tbody>
  )
  const head = (
    <thead>
      <tr>
        <th scope="col">
          <span className="visually-hidden">Place</span>
        </th>
        <th scope="col">Won</th>
        <th scope="col">League</th>
      </tr>
    </thead>
  )
  return (
    <div className={`choice__team choice__team--${side}`}>
      <h3 className="choice__title">
        {team.name}: {teamEdgeCopy(edge)}
      </h3>
      <table>
        {head}
        {GROUPS.map(table)}
      </table>
      <details className="roles">
        <summary>{GAME_1.title}, which the answer also needs</summary>
        <table>
          {head}
          {table(GAME_1)}
        </table>
      </details>
      <p className="choice__note">
        {plural(games, 'game')}. The league is the {number(scout.selection.length - games)} games that{' '}
        {team.name} did not play.
      </p>
    </div>
  )
}
