import { useEffect, useRef } from 'react'
import { hasList, type Runway } from '../../engine/runway.ts'
import type { Edit } from '../../engine/crew.ts'
import type { Coverage } from '../../data/planner.ts'
import { ROLE_NAMES } from '../../ui/format.ts'
import { LightMark } from '../../ui/LightMark.tsx'
import { addressOf } from '../../ui/useScreen.ts'
import { recordNote } from '../runway/copy.ts'
import { changesCopy, gamesCopy, nameOfStarter } from './copy.ts'
import { PoolActions } from './PoolActions.tsx'
import { PoolSearch } from './PoolSearch.tsx'
import './Pool.css'

interface Props {
  runway: Runway
  champions: { id: string; name: string }[]
  coverage: Coverage
  championName: (id: string) => string
  onEdit: (championId: string, edit: Edit) => void
  /** Drops every note on this player, and nothing else. */
  onRestore: () => void
  onClose: () => void
}

/** The pool of a player, next to the runway it lights. */
export function PoolEditor({ runway, champions, coverage, championName, onEdit, onRestore, onClose }: Props) {
  const { starter, record, side } = runway
  const { lights, removed = [] } = starter
  const input = useRef<HTMLInputElement>(null)
  // Without moving the page: the runway that is being lit has to stay in view.
  useEffect(() => input.current?.focus({ preventScroll: true }), [])

  const player = nameOfStarter(starter)
  const changes = changesCopy(starter)
  const note = recordNote(record, starter, coverage)
  return (
    <section className={`card pool pool--${side}`} aria-labelledby="card-title">
      <header className="card__head">
        <h2 id="card-title">
          {ROLE_NAMES[starter.role]} {starter.player ?? ''}
        </h2>
        <button type="button" className="button button--small button--main" onClick={onClose}>
          Done
        </button>
      </header>
      <p className="card__text pool__intro">
        {note && !hasList(starter) ? note.replace(/ This runway starts empty.*$/, '') : note}{' '}
        Add the champions you know {starter.player ?? 'this player'} plays.
      </p>
      <PoolSearch ref={input} {...{ starter, champions, onEdit }} />
      <ul className="pool__list">
        {lights.toReversed().map((light) => (
          <li key={light.championId}>
            <LightMark state={{ kind: 'available' }} added={light.added} practice={light.practice} marked={light.marked} />
            <span className="pool__name">
              {championName(light.championId)} <small>{gamesCopy(light)}</small>
            </span>
            <PoolActions {...{ light, onEdit }} name={championName(light.championId)} />
          </li>
        ))}
        {removed.map((light) => (
          <li key={light.championId} className="pool__removed">
            <LightMark state={{ kind: 'available' }} removed />
            <span className="pool__name">
              {championName(light.championId)} <small>Removed by you. {gamesCopy(light)}</small>
            </span>
            <PoolActions {...{ light, onEdit }} removed name={championName(light.championId)} />
          </li>
        ))}
      </ul>
      {changes && (
        <p className="card__text">
          Yours: {changes}.{' '}
          <button type="button" className="link" onClick={onRestore}>
            Restore only {player}
          </button>
        </p>
      )}
      <p className="card__text pool__private">
        Highlight puts a small diamond next to a champion, to find it at a glance. It changes no number.
      </p>
      <p className="card__text pool__private">
        Saved only in this browser. <a href={addressOf('crew')}>See both lineups</a>
      </p>
    </section>
  )
}
