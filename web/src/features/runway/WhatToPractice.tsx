import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { OwnGames, Planner } from '../../data/planner.ts'
import { otherSide, type Lineups, type Starter } from '../../engine/types.ts'
import type { Candidate, PracticeList } from '../../engine/practice.ts'
import { starterOf, type Runway } from '../../engine/runway.ts'
import { ChampionArt } from '../../ui/ChampionArt.tsx'
import { number, ROLE_NAMES } from '../../ui/format.ts'
import { cannotAdd } from '../pool/copy.ts'
import { Games } from './Evidence.tsx'
import {
  emptyCopy,
  moreCopy,
  noneCopy,
  openCopy,
  ownCopy,
  ownNote,
  ownOf,
  prosShareCopy,
  rivalCopy,
  rivalUnknownCopy,
  ruleCopy,
  whyNotCopy,
} from './practice-copy.ts'
import './WhatToPractice.css'

interface Props {
  runway: Runway
  lineups: Lineups
  planner: Planner
  list: PracticeList
  /** Games of the series. */
  length: number
  championName: (id: string) => string
  loadOwnGames: Dataset['loadOwnGames']
  /** Marks a champion to practice, or takes it off. */
  onMark: (championId: string, isMarked: boolean) => void
  /** Fills the series with the example. Only while nothing is planned, when every champion is open. */
  onExample?: () => void
}

type Own = { kind: 'loading' } | { kind: 'failed' } | ({ kind: 'ready' } & OwnGames)

/** The games of the player, asked for when the panel opens. The list never waits for them. */
function useOwnGames(load: Dataset['loadOwnGames'], playerId: string | null) {
  const [asked, setAsked] = useState(0)
  const [found, setFound] = useState<{ playerId: string | null; own: Own }>({ playerId: null, own: { kind: 'loading' } })
  useEffect(() => {
    if (playerId === null) return
    let current = true
    load(playerId).then(
      (own) => current && setFound({ playerId, own: { kind: 'ready', ...own } }),
      (error: unknown) => {
        console.warn('The games of the player did not arrive.', error)
        if (current) setFound({ playerId, own: { kind: 'failed' } })
      },
    )
    return () => {
      current = false
    }
  }, [load, playerId, asked])
  const own: Own = found.playerId === playerId ? found.own : { kind: 'loading' }
  return { own, retry: () => setAsked(asked + 1) }
}

/** What really scrolls: the panel, or the card in it. */
const scrollerOf = (element: Element): Element | null => {
  for (let box = element.parentElement; box; box = box.parentElement) {
    if (box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY)) return box
  }
  return null
}

const buttonOf = (championId: string) =>
  document.querySelector<HTMLElement>(`[data-practice="${CSS.escape(championId)}"]`)

/**
 * What a player of ours could practice: champions out of their pool, and in which games of this plan they would be
 * open. It counts and orders. Whether they should is for the coach.
 */
export function WhatToPractice(props: Props) {
  const { runway, lineups, planner, list, length, championName, loadOwnGames, onMark, onExample } = props
  const { starter, side } = runway
  const { role } = starter
  const rival = starterOf(lineups, otherSide(side), role)
  const { own, retry } = useOwnGames(loadOwnGames, starter.playerId)
  const { shown, whyNot, marked, more, total } = list
  /** One player cannot have any number of them. It is the same for every row, so it is said once. */
  const refusal = shown.concat(more).flatMap(({ championId, isMarked }) => (isMarked ? [] : (cannotAdd(starter, championId, championName(championId)) ?? [])))[0]
  const notes = [
    refusal ?? null,
    ownNote(starter, own.kind !== 'ready' || own.isWhole),
    rivalUnknownCopy(rival, lineups[otherSide(side)].name),
  ].filter((one) => one !== null)

  // The text over the list grows when something is marked. What was pressed stays under the pointer all the same.
  const pressed = useRef<{ championId: string; top: number } | null>(null)
  useLayoutEffect(() => {
    const { current } = pressed
    pressed.current = null
    const button = current && buttonOf(current.championId)
    if (button) scrollerOf(button)?.scrollBy(0, button.getBoundingClientRect().top - current.top)
  })

  const row = (one: Candidate) => {
    const { championId, isMarked } = one
    const name = championName(championId)
    const theirs = rivalCopy(one, rival)
    return (
      <li key={championId} className="drill">
        <div className="drill__head">
          <ChampionArt name={name} size={24} />
          <strong>{name}</strong>
          <button
            type="button"
            className="drill__mark"
            data-practice={championId}
            aria-label={`${isMarked ? 'Take it off' : 'Practice it'}: ${name}`}
            disabled={!isMarked && refusal !== undefined}
            onClick={(event) => {
              pressed.current = { championId, top: event.currentTarget.getBoundingClientRect().top }
              onMark(championId, !isMarked)
            }}
          >
            {isMarked ? 'Take it off' : 'Practice it'}
          </button>
        </div>
        <p>
          {!onExample && openCopy(one, length, lineups)} <span className="drill__pros">{prosShareCopy(one, total)}</span>
        </p>
        {/* Its games are behind the light of the opponent. Two lines to press, one on the other, would be too close. */}
        {theirs && <p>{theirs}</p>}
        <OwnLine {...{ own, planner, championId, starter }} />
      </li>
    )
  }

  const why = whyNot && whyNotCopy(whyNot, championName(whyNot.championId), total, role, lineups)
  return (
    <section className="to-practice" aria-labelledby="to-practice-title">
      <header>
        <h3 id="to-practice-title">What to practice</h3>
        <span>
          {number(total)} {ROLE_NAMES[role]} picks
        </span>
      </header>
      {onExample && shown.length > 0 && (
        <p className="to-practice__note">
          Nothing planned yet, so every one is open.{' '}
          <button type="button" className="link" onClick={onExample}>
            Load the example series
          </button>
        </p>
      )}
      {notes.map((note) => (
        <p key={note} className="to-practice__note">
          {note}
        </p>
      ))}
      {own.kind === 'failed' && (
        <p className="to-practice__note" role="alert">
          The games of {starter.player} could not be loaded.{' '}
          <button type="button" className="link" onClick={retry}>
            Try again
          </button>
        </p>
      )}
      {shown.length === 0 ? <p className="to-practice__note">{emptyCopy(role)}</p> : <ol>{shown.map(row)}</ol>}
      {why && (
        <p className="to-practice__why">
          <strong>{why.text}</strong>
          <span>{why.sample}</span>
        </p>
      )}
      {marked.length > 0 && (
        <>
          <h4>Also on your list to practice</h4>
          <ol>{marked.map(row)}</ol>
        </>
      )}
      {more.length > 0 && (
        <details className="to-practice__more">
          <summary>{moreCopy(more.length, role)}</summary>
          <ol>{more.map(row)}</ol>
        </details>
      )}
      <p className="to-practice__rule">{ruleCopy(list, side, role, lineups, planner)}</p>
    </section>
  )
}

interface OwnProps {
  own: Own
  planner: Planner
  championId: string
  starter: Starter
}

/** What the player has done with it. While nobody knows, it never says that there are no games. */
function OwnLine({ own, planner, championId, starter }: OwnProps) {
  const { player, recordedGames } = starter
  // Without any game in the data it is said once, over the list.
  if (player === null || recordedGames === 0 || own.kind === 'failed') return null
  if (own.kind === 'loading') return <p>{player}: …</p>
  const found = ownOf(own, championId, planner)
  const text = ownCopy(found, starter, planner)
  if (!text) return <p>{noneCopy(starter, own.isWhole)}</p>
  return (
    <details className="drill__proof">
      <summary>{text}</summary>
      <Games games={[...found.year, ...found.before]} />
    </details>
  )
}

interface RivalProps {
  marks: string[]
  championName: (id: string) => string
  onMark: (championId: string) => void
}

/** What somebody marked for a player who is not ours now. It is lit, and can be taken off: the list is only for us. */
export function MarkedForRival({ marks, championName, onMark }: RivalProps) {
  return (
    <section className="to-practice" aria-labelledby="to-practice-title">
      <header>
        <h3 id="to-practice-title">Marked to practice</h3>
      </header>
      <p className="to-practice__note">Marked while this team was yours, or in a plan that you opened.</p>
      <ol>
        {marks.map((championId) => {
          const name = championName(championId)
          return (
            <li key={championId} className="drill">
              <div className="drill__head">
                <ChampionArt name={name} size={24} />
                <strong>{name}</strong>
                <button
                  type="button"
                  className="drill__mark"
                  data-practice={championId}
                  aria-label={`Take it off: ${name}`}
                  onClick={() => onMark(championId)}
                >
                  Take it off
                </button>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
