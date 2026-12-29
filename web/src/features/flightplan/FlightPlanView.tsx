import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Scout } from '../../data/scout.ts'
import { ROLE_NAMES } from '../../ui/format.ts'
import { Sideways } from '../../ui/Sideways.tsx'
import { lineupsOf } from '../runway/plan.ts'
import { originOf, type KnownReplays } from '../runway/real-copy.ts'
import type { Session } from '../runway/useSession.ts'
import { CopyLink } from '../session/CopyLink.tsx'
import { NOTES, toNotes } from '../session/saved.ts'
import {
  alertsScope,
  mayBanTitle,
  onPaper,
  plannedBansTitle,
  PRACTICE_SCOPE,
  PRACTICE_TITLE,
  sheetOf,
  sheetText,
  type Sheet,
  type SheetTeam,
} from './sheet.ts'
import './FlightPlan.css'

export interface FlightPlanProps {
  dataset: Dataset
  session: Session
  replays: KnownReplays
}

type Copied = 'no' | 'yes' | 'by-hand'

/** The plan on one page, for the staff: to print, to save as PDF or to paste somewhere. */
export function FlightPlanView({ dataset, session, replays }: FlightPlanProps) {
  const { planner, invented } = dataset
  const { history, dispatch, teams } = session
  const plan = history.present
  const [scout, setScout] = useState<Scout | 'loading' | 'failed'>('loading')
  const [asked, setAsked] = useState(0)
  const [copied, setCopied] = useState<Copied>('no')
  const byHand = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    let current = true
    dataset.loadScout().then(
      (loaded) => current && setScout(loaded),
      (error: unknown) => {
        console.error(error)
        if (current) setScout('failed')
      },
    )
    return () => {
      current = false
    }
  }, [dataset, asked])

  const lineups = useMemo(() => lineupsOf(teams, plan), [teams, plan])
  const report = typeof scout === 'string' ? null : scout
  const sheet = useMemo(
    () => sheetOf({ plan, lineups, planner, scout: report, replays, invented }),
    [plan, lineups, planner, report, replays, invented],
  )

  // The name that a browser gives to the PDF.
  useEffect(() => {
    const before = document.title
    document.title = `${sheet.title}, Staff sheet`
    return () => {
      document.title = before
    }
  }, [sheet.title])
  useEffect(() => {
    if (copied === 'by-hand') byHand.current!.select()
  }, [copied])

  const copy = () => {
    const text = sheetText(sheet)
    const done = navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('No clipboard'))
    done.then(
      () => setCopied('yes'),
      () => setCopied('by-hand'),
    )
  }
  const loading = scout === 'loading'
  // Nobody copies or prints a sheet that is about to say who really made its picks.
  const isUnnamed = replays.kind === 'waiting' && originOf(plan, replays) === 'unknown'

  return (
    <main className="flightplan">
      <div className="flightplan__tools">
        <a className="button" href="#runway">
          Back to Runway
        </a>
        <button type="button" className="button" disabled={loading || isUnnamed} onClick={copy}>
          Copy as text
        </button>
        <button type="button" className="button button--main" disabled={loading || isUnnamed} onClick={() => window.print()}>
          Print or save as PDF
        </button>
        <CopyLink {...{ session, planner }} />
        <p role="status">
          {copied === 'yes' && 'Copied. Paste it where your staff reads it.'}
          {copied === 'by-hand' && 'The browser did not let the app copy. The text is selected below: copy it from there.'}
        </p>
      </div>
      {copied === 'by-hand' && (
        <textarea
          ref={byHand}
          className="flightplan__text"
          aria-label="The plan as text"
          readOnly
          rows={8}
          value={sheetText(sheet)}
        />
      )}
      <Paper
        sheet={sheet}
        isLoading={loading}
        onNotes={(text) => dispatch({ type: 'notes', text: toNotes(text) })}
        scouting={
          loading ? (
            <p>Reading what {lineups.them.name} repeated…</p>
          ) : scout === 'failed' ? (
            <p>
              The report of {lineups.them.name} could not be loaded.{' '}
              <button
                type="button"
                className="link no-print"
                onClick={() => {
                  setScout('loading')
                  setAsked(asked + 1)
                }}
              >
                Try again
              </button>
            </p>
          ) : null
        }
      />
    </main>
  )
}

interface PaperProps {
  sheet: Sheet
  onNotes: (text: string) => void
  /** In the place of the tendencies while they are not here. */
  scouting: ReactNode
  /** The report is on its way: what it says of the plan waits, and is not missing. */
  isLoading: boolean
}

function Paper({ sheet, onNotes, scouting, isLoading }: PaperProps) {
  const { title, detail, origin, teams, curve, alerts, practice, outlook, tendencies, plannedBans, ahead, theyMayBan, notes, terms } = sheet
  const teamName = (side: SheetTeam['side']) => teams.find((team) => team.side === side)!.name
  return (
    <article className="sheet" aria-label="Staff sheet">
      <header className="sheet__head">
        <h1>{title}</h1>
        <p className="sheet__brand">Staff sheet</p>
        <p>
          {detail} {origin}
        </p>
      </header>

      {teams.map((team) => (
        <TeamTable key={team.side} team={team} />
      ))}

      <section className="sheet__alerts">
        <div className="sheet__what">
          <h2>Alerts</h2>
          <p>{alertsScope(sheet)}</p>
        </div>
        {alerts.length > 0 && (
          <ul>
            {alerts.map(({ side, who, text }) => (
              <li key={`${side}${who}`}>
                <strong>
                  {teamName(side)} {who}.
                </strong>{' '}
                {text}
              </li>
            ))}
          </ul>
        )}
        <p className="sheet__small">{curve}</p>
      </section>

      {practice.length > 0 && (
        <section className="sheet__practice">
          <div className="sheet__what">
            <h2>{PRACTICE_TITLE}</h2>
            <p>{PRACTICE_SCOPE}</p>
          </div>
          <ul>
            {practice.map(({ who, champions }) => (
              // On paper one goes after the other, in the same lines.
              <Fragment key={who}>
                <li>
                  <strong>{who}:</strong> {onPaper(champions)}
                </li>{' '}
              </Fragment>
            ))}
          </ul>
        </section>
      )}

      {/* Not an alert: nothing here is planned. */}
      {(outlook ?? ahead) && (
        <section className="sheet__outlook">
          <div className="sheet__what">
            <h2>Look ahead</h2>
            {outlook && <p>{outlook.title}</p>}
          </div>
          {outlook && (
            <ul>
              {outlook.items.map(({ side, who, text }) => (
                <li key={`${side}${who}`}>
                  <strong>
                    {teamName(side)} {who},
                  </strong>{' '}
                  {text}
                </li>
              ))}
            </ul>
          )}
          {ahead && <p className="sheet__small">{ahead}</p>}
        </section>
      )}

      <section className="sheet__repeats">
        <h2>{tendencies?.title ?? 'What the opponent repeated'}</h2>
        {scouting}
        {tendencies && (
          <>
            {tendencies.items.length > 0 && (
              <ol>
                {tendencies.items.map(({ title: what, sample, asides }) => (
                  <li key={what}>
                    <strong>{what}</strong> {sample} {asides.length > 0 && <em>{asides.join(' ')}</em>}
                  </li>
                ))}
              </ol>
            )}
            <p className="sheet__small">{tendencies.about.join(' ')}</p>
          </>
        )}
        {plannedBans.length > 0 && !isLoading && (
          <p className="sheet__may-ban">
            <strong>{plannedBansTitle(sheet)}:</strong> {plannedBans.join(' ')}
          </p>
        )}
        {theyMayBan && (
          <p className="sheet__may-ban">
            <strong>{mayBanTitle(sheet)}:</strong> {theyMayBan}
          </p>
        )}
      </section>

      <section className={`sheet__notes ${notes === '' ? 'no-print' : ''}`}>
        <h2>
          <label htmlFor="staff-notes">Staff notes</label>
        </h2>
        <textarea
          id="staff-notes"
          className="no-print"
          rows={5}
          value={notes}
          placeholder="What the staff has to remember. Plain text, and it goes in the link of the plan."
          aria-describedby="staff-notes-left"
          onChange={(event) => onNotes(event.target.value)}
        />
        <p id="staff-notes-left" className="sheet__small no-print">
          {notes.length} of {NOTES.characters} characters, {NOTES.lines} lines at most. Another matchup starts
          with empty notes.
        </p>
        {/* A box to write in cuts what does not fit: paper gets the text itself. */}
        <p className="sheet__written">{notes}</p>
      </section>

      <footer className="sheet__foot">
        <p>{terms}</p>
        <p>
          Match data provided by GRID. FearlessRunway isn't endorsed by Riot Games and doesn't reflect the
          views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games
          properties. Riot Games, and all associated properties are trademarks or registered trademarks of
          Riot Games, Inc.
        </p>
      </footer>
    </article>
  )
}

function TeamTable({ team: { side, name, rows, bans, brokenBans } }: { team: SheetTeam }) {
  const planned = bans.some((names) => names.length > 0)
  return (
    <section className={`sheet__team sheet__team--${side}`}>
      <Sideways className="sheet__scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <h2>{name}</h2>
              </th>
              {bans.map((_, game) => (
                <th key={game} scope="col">
                  Game {game + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ role, player, pool, league, thatDay, earlier, cells }) => (
              <tr key={role}>
                <th scope="row">
                  <strong>{ROLE_NAMES[role]}</strong> {player} {thatDay && <em className="sheet__by">{thatDay}</em>}{' '}
                  {earlier && <em className="sheet__earlier">{earlier}</em>}
                  <small>
                    {pool}. {league}
                  </small>
                </th>
                {cells.map(({ options, ahead, alert, level, pick, broken }, game) => (
                  <td key={game} className={`sheet__cell sheet__cell--${level}`}>
                    <b>{options}</b>
                    {ahead && <span className="sheet__ahead"> · {ahead}</span>}
                    {alert && <span className="sheet__alert">{alert}</span>}
                    {pick && (
                      <span className="sheet__pick">
                        {broken && '✕ '}
                        {pick}
                        {broken && <small>already played</small>}
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="sheet__bans">
              <th scope="row">
                <strong>Bans</strong> <small>{planned ? `Planned for ${name}` : 'None planned'}</small>
              </th>
              {bans.map((names, game) => (
                <td key={game}>
                  {names.map((ban, index) => (
                    <Fragment key={ban}>
                      {index > 0 && ', '}
                      {brokenBans[game]!.includes(ban) ? (
                        <>
                          ✕ {ban} <small>(already played)</small>
                        </>
                      ) : (
                        ban
                      )}
                    </Fragment>
                  ))}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </Sideways>
    </section>
  )
}
