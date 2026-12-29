import { useEffect, useRef } from 'react'
import type { Planner } from '../data/planner.ts'
import { errorCopy, whyCopy } from '../features/runway/look-ahead-copy.ts'
import { isFresh, methodCopy, missingCopy } from './coverage.ts'
import { date, number } from './format.ts'
import { Sideways } from './Sideways.tsx'
import './Confirm.css'
import './Help.css'

const EVERYWHERE: [keys: string[], what: string][] = [
  [['Ctrl Z', 'Ctrl Y'], 'Undo and redo'],
  [['Esc'], 'Close what is open'],
]
const KEYS: typeof EVERYWHERE = [
  [['1', '5'], 'Go to Game 1, 2, 3, 4 or 5'],
  [['/'], 'Search a champion'],
  [['Enter'], 'Look at a champion. Again, put it in the next turn'],
  [['←', '→', '↑', '↓'], 'Move along the lights of a runway'],
]
const REPLAY_KEYS: [keys: string[], what: string][] = [
  [['Space'], 'Play and pause'],
  [['←', '→'], 'One turn back or forward'],
]

const Keys = ({ rows }: { rows: typeof KEYS }) => (
  <dl className="help__keys">
    {rows.map(([keys, what]) => (
      <div key={what}>
        <dt>
          {keys.map((key, index) => (
            <span key={key}>
              {keys[0] === '1' && index > 0 && ' to '}
              <kbd>{key}</kbd>
            </span>
          ))}
        </dt>
        <dd>{what}</dd>
      </div>
    ))}
  </dl>
)

interface Props {
  planner: Planner
  /** Opens on the part with the test of what would be left, for who comes from a sentence about it. */
  onTest?: boolean
  onClose: () => void
  /** Shows the welcome of the first visit again. */
  onWelcome: () => void
}

/** How to use the app in three steps, its keys, and what its data covers. It never opens on its own. */
export function Help({ planner, onTest = false, onClose, onWelcome }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const test = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const element = dialog.current!
    if (!element.open) element.showModal()
    if (onTest) {
      test.current?.focus({ preventScroll: true })
      test.current?.scrollIntoView({ block: 'start' })
    }
    const onClick = (event: MouseEvent) => event.target === element && element.close()
    element.addEventListener('click', onClick)
    return () => element.removeEventListener('click', onClick)
  }, [onTest])
  const { coverage, comfortGames, windowDays } = planner
  return (
    <dialog ref={dialog} className="confirm help" aria-labelledby="help-title" onClose={onClose}>
      <div className="help__body">
        <header>
          <h2 id="help-title">How it works</h2>
          <button type="button" className="card__close" aria-label="Close help" onClick={() => dialog.current!.close()}>
            ×
          </button>
        </header>
        <ol className="help__steps">
          <li>
            <strong>Read the runways.</strong> Each role is a runway, and each light a comfort pick: a champion
            the player used in {comfortGames} or more pro games in the last {windowDays} days. The big number is
            how many they can choose from.
          </li>
          <li>
            <strong>Fill the draft.</strong> Press a champion to see what it costs, and press it again to put it
            in the turn marked Next: a ban or a pick. With a mouse, you can also drag it to any turn. Skip bans
            goes through picks only, and keeps the bans that are there.
          </li>
          <li>
            <strong>Look at the games after it.</strong> What is played is gone for both teams. Undo takes back
            any change.
          </li>
        </ol>
        <p>
          <strong>See Mid game by game</strong> shows both players of a role in all the games at once. Champions that your
          player used before the last {windowDays} days are unlit there: they count only if you say that the player still
          has them, or will practice them.
        </p>
        <p>
          <strong>What to practice,</strong> in the panel of each player of yours, lists champions out of their pool and
          in which games of your plan they would still be open. <strong>To practice against common picks,</strong> Ghost
          Draft lets the opponent take them. They are not the picks of this opponent.
        </p>

        <button
          type="button"
          className="button button--small"
          onClick={() => {
            // Closed first: the focus goes back to where it was, and the welcome leaves it there too.
            dialog.current!.close()
            onWelcome()
          }}
        >
          Show the welcome again
        </button>

        <h3>What the data covers</h3>
        <Sideways className="help__scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">League</th>
                <th scope="col">Series</th>
                <th scope="col">Games</th>
                <th scope="col">First</th>
                <th scope="col">Last</th>
              </tr>
            </thead>
            <tbody>
              {coverage.leagues.toReversed().map(({ league, season, series, games, first, last }) => (
                <tr key={`${league}${season}`}>
                  <th scope="row">
                    {league} {season}
                  </th>
                  <td>{number(series)}</td>
                  <td>{number(games)}</td>
                  <td>{date(first)}</td>
                  <td>{date(last)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Sideways>
        <p>
          <strong>{missingCopy(coverage)}</strong> A player from there can have fewer games here than they have
          played, or none. Comfort picks use the last {windowDays} days before {date(planner.referenceDate)}.
        </p>

        {planner.lookAhead && (
          <>
            <h3 ref={test} tabIndex={-1}>
              What would be left in a game to come
            </h3>
            <p>
              Next to the big number of a game to come,{' '}
              <strong>“{isFresh(planner.lookAhead) ? 'usually 5 left' : 'about 8 left'}”</strong> is what that player would
              still have by then, for the games before it without a plan. The big number and its alerts never count with
              it. {methodCopy(planner)} {errorCopy(planner)} {whyCopy(planner)}
            </p>
          </>
        )}

        <h3>Keys</h3>
        <div className="help__columns">
          <div>
            <h4>In Runway</h4>
            <Keys rows={KEYS} />
          </div>
          <div>
            <h4>Where the plan is</h4>
            <Keys rows={EVERYWHERE} />
            <h4>In Replay</h4>
            <Keys rows={REPLAY_KEYS} />
          </div>
        </div>
        <p>
          There is no account, no cookies and no analytics, and what you write stays in this browser, unless you send it to
          somebody in a file or a link.
        </p>
      </div>
    </dialog>
  )
}
