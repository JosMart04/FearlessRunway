import { useMemo, useRef, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import { recordOf } from '../../engine/runway.ts'
import { ROLES, SIDES, type Role, type Side } from '../../engine/types.ts'
import { plural, ROLE_NAMES } from '../../ui/format.ts'
import { LightMark } from '../../ui/LightMark.tsx'
import { lineupsOf } from '../runway/plan.ts'
import type { Session } from '../runway/useSession.ts'
import { useShortcuts } from '../runway/useShortcuts.ts'
import { BackToOriginal } from '../session/BackToOriginal.tsx'
import { WorkFile } from '../session/WorkFile.tsx'
import { crewCopy, historyOf } from './copy.ts'
import { Dossier } from './Dossier.tsx'
import './Crew.css'

export interface CrewProps {
  dataset: Dataset
  session: Session
}

/** The ten players of the matchup: what the record knows of each one, and what it does not. */
export function CrewView({ dataset, session }: CrewProps) {
  const { planner } = dataset
  const { history, dispatch, teams, players, pool, focus } = session
  const plan = history.present
  const lineups = useMemo(() => lineupsOf(teams, plan), [teams, plan])
  const names = useMemo(() => new Map(planner.champions.map(({ id, name }) => [id, name])), [planner])
  const dossier = useRef<HTMLDivElement>(null)

  // Opens with the player it came from, or with the first one the record cannot speak for.
  const [selected, setSelected] = useState<{ side: Side; role: Role }>(() => {
    if (focus?.kind === 'pool') return { side: focus.side, role: focus.role }
    for (const side of SIDES) {
      const unknown = lineups[side].starters.find((starter) => recordOf(starter) !== 'known')
      if (unknown) return { side, role: unknown.role }
    }
    return { side: 'us', role: 'top' }
  })
  const starter = lineups[selected.side].starters.find((one) => one.role === selected.role)!
  const team = lineups[selected.side].name
  const title = crewCopy(SIDES.flatMap((side) => lineups[side].starters), planner.coverage)

  useShortcuts({
    search: () => dossier.current?.querySelector<HTMLInputElement>('.pool__add input')?.focus(),
  })

  const select = (side: Side, role: Role) => {
    setSelected({ side, role })
    // Below the lists on a small screen: without this, nothing would seem to happen.
    if (window.matchMedia('(width < 1100px)').matches) {
      requestAnimationFrame(() => dossier.current?.scrollIntoView({ block: 'start' }))
    }
  }

  return (
    <main className="crew">
      <header className="crew__head">
        <h1>{title.title}</h1>
        <p>{title.detail}</p>
      </header>
      <div className="crew__row">
        <div className="crew__teams">
          {SIDES.map((side) => {
            const together = players.data ? historyOf(lineups[side].starters, players.data) : []
            return (
              <section key={side} className={`team team--${side}`} aria-labelledby={`team-${side}`}>
                <h2 id={`team-${side}`}>{lineups[side].name}</h2>
                <ul>
                  {ROLES.map((role) => {
                    const one = lineups[side].starters.find((other) => other.role === role)!
                    const { lights, removed = [] } = one
                    return (
                      <li key={role}>
                        <button
                          type="button"
                          className="team__player"
                          aria-pressed={selected.side === side && selected.role === role}
                          aria-label={`${ROLE_NAMES[role]}, ${one.player ?? 'open spot'}: ${plural(lights.length, 'champion')}`}
                          onClick={() => select(side, role)}
                        >
                          <span className="team__role">{ROLE_NAMES[role]}</span>
                          <strong>{one.player ?? 'Open spot'}</strong>
                          <span className="team__lights">
                            {lights.map((light) => (
                              <LightMark
                                key={light.championId}
                                state={{ kind: 'available' }}
                                added={light.added}
                                practice={light.practice}
                                marked={light.marked}
                              />
                            ))}
                            {removed.map((light) => (
                              <LightMark key={light.championId} state={{ kind: 'available' }} removed />
                            ))}
                            {lights.length + removed.length === 0 && 'No champions yet'}
                          </span>
                          <b>{lights.length}</b>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                {together.length > 0 && (
                  <div className="team__history">
                    <h3>They have played together</h3>
                    <ul>
                      {together.map(({ key, who, detail }) => (
                        <li key={key}>
                          <strong>{who}</strong> {detail}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )
          })}
        </div>
        <div ref={dossier} className="crew__player">
          <Dossier
            key={`${team}-${selected.side}-${selected.role}`}
            {...{ dataset, team, starter }}
            side={selected.side}
            role={selected.role}
            players={players}
            crew={plan.crew}
            championName={(id) => names.get(id) ?? 'Unknown champion'}
            onEdit={(championId, edit) =>
              dispatch({ type: 'crew', crew: pool.edited(selected.side, selected.role, championId, edit) })
            }
            onRestore={() => dispatch({ type: 'crew', crew: pool.restored(selected.side, selected.role) })}
            onCrew={(crew) => dispatch({ type: 'crew', crew })}
          />
        </div>
      </div>
      <section className="kept" aria-labelledby="kept-title">
        <div>
          <h2 id="kept-title">Saved only in this browser</h2>
          <p>
            Your notes, lineups and series stay here for your next visit. Nothing you write is sent
            anywhere, unless you send it in a file or a link: there is no account, no server, no cookies and
            no analytics.
          </p>
        </div>
        <WorkFile {...{ session, planner }} />
        <div>
          <h3>Start over</h3>
          <p>
            Reset series, in Runway, clears picks and bans only. Restore, on a player, clears your notes on
            that player only. This one takes everything:
          </p>
          <BackToOriginal {...{ session, planner }} className="button" />
        </div>
      </section>
    </main>
  )
}
