import type { ReactNode } from 'react'
import type { Measured, Planner } from '../../data/planner.ts'
import type { Replay } from '../../data/replay.ts'
import { errorOf, missOf, totalOf, type NightPlayer } from '../../engine/night.ts'
import type { Runway } from '../../engine/runway.ts'
import { SIDES, type Side } from '../../engine/types.ts'
import { date, ROLE_NAMES } from '../../ui/format.ts'
import { LightMark } from '../../ui/LightMark.tsx'
import { gamesAheadCopy, orderCopy, poolCopy, spendingCopy } from '../runway/look-ahead-copy.ts'
import { missesCopy, notPlayedCopy, offCopy, oneAGameError } from './night-copy.ts'
import '../runway/Panel.css'

const teamOf = (replay: Replay, side: Side) => replay.teams[side === 'us' ? 0 : 1].name

/** Before the series: what the lights and the numbers are, and how far this usually is. */
export function EveNotes({ replay, measured }: { replay: Replay; measured: Measured | null }) {
  const { games, days } = replay.nightBefore
  return (
    <section className="tally night" aria-labelledby="night-title">
      <h2 id="night-title">What the rule would have said</h2>
      <p>
        <strong>Usually left</strong> is how many comfort picks each player would still have. It comes from how often
        pros picked each champion while it was still open.
      </p>
      <ul className="tally__marks">
        {[1, 0.6, 0.25].map((chance) => (
          <li key={chance}>
            <LightMark state={{ kind: 'available' }} chance={chance} />
            <span>
              {chance === 1 ? 'Still open nearly always.' : `Still open about ${chance * 100}% of the time by that game.`}
            </span>
          </li>
        ))}
      </ul>
      <p>
        <strong>Only what was known.</strong> The {games} pro games from {date(days[0])} to {date(days[1])}. Nothing of{' '}
        {date(replay.day)} or later is in it.
      </p>
      <p>
        Nobody knew how many games there would be, so it speaks of every one that the format allows.{' '}
        {measured && (
          <>
            In the test it was off by {(measured.eve / 100).toFixed(1)} comfort picks on average, over {measured.series}{' '}
            series of the {measured.season}.
          </>
        )}
      </p>
    </section>
  )
}

/** While it is played: the ten players before this game, what was said and what was left. */
export function NightTally({ replay, players, game }: { replay: Replay; players: NightPlayer[]; game: number }) {
  if (game === 0) {
    return (
      <section className="tally night" aria-labelledby="night-title">
        <h2 id="night-title">Said and left</h2>
        <p>Before Game 1 nothing has been spent: there is nothing to say yet. The table starts with Game 2.</p>
      </section>
    )
  }
  const soFar = Array.from({ length: game }, (_, index) => index + 1)
  return (
    <section className="tally night" aria-labelledby="night-title">
      <h2 id="night-title">Said and left, Game {game + 1}</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">Player</span>
            </th>
            <th scope="col">Said</th>
            <th scope="col">Left</th>
            <th scope="col">
              <span className="visually-hidden">Difference</span>
            </th>
          </tr>
        </thead>
        {/* The same order as the runways: the rival on top. */}
        {SIDES.toReversed().map((side) => (
          <tbody key={side}>
            <tr>
              <th scope="rowgroup" colSpan={4} className={`tally__team tally__team--${side}`}>
                {teamOf(replay, side)}
              </th>
            </tr>
            {players
              .filter((player) => player.side === side)
              .map((player) => {
                const { said, left, off } = missOf(player, game)!
                return (
                  <tr key={player.lane}>
                    <th scope="row">{player.starter.player}</th>
                    <td>{said}</td>
                    <td>
                      <b>{left}</b>
                    </td>
                    <td className={off === 0 ? '' : 'night__off'}>{offCopy(off)}</td>
                  </tr>
                )
              })}
          </tbody>
        ))}
      </table>
      <p>
        So far, off by {errorOf(players, soFar)!.toFixed(1)} on average; taking one away per game, by{' '}
        {oneAGameError(players, soFar)}. Left is before the bans of the game, which the
        rule does not count.
      </p>
    </section>
  )
}

interface RecapProps {
  replay: Replay
  players: NightPlayer[]
  onGame: (game: number) => void
}

/** The whole series: what was said against what was left, for the ten players, misses included. */
export function NightRecap({ replay, players, onGame }: RecapProps) {
  const games = replay.games.map((_, game) => game).slice(1)
  return (
    <main className="recap recap--night">
      <table>
        <caption className="visually-hidden">
          Comfort picks that the rule said the night before, and the ones that were left before each game
        </caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">Player</span>
            </th>
            <th scope="col">Pool</th>
            {games.map((game) => (
              <th key={game} scope="col">
                <button type="button" onClick={() => onGame(game)}>
                  Game {game + 1}
                </button>
                <span className="night__legend">said, left</span>
              </th>
            ))}
          </tr>
        </thead>
        {SIDES.toReversed().map((side) => (
          <tbody key={side} className={`recap__team recap__team--${side}`}>
            <tr className="recap__total">
              <th scope="rowgroup" colSpan={2 + games.length}>
                {teamOf(replay, side)}
              </th>
            </tr>
            {players
              .filter((player) => player.side === side)
              .map((player) => (
                <tr key={player.lane}>
                  <th scope="row">
                    <strong>{ROLE_NAMES[player.starter.role]}</strong> <span>{player.starter.player}</span>
                  </th>
                  <td className="night__pool">{player.pool}</td>
                  {games.map((game) => {
                    const { said, left, off } = missOf(player, game)!
                    return (
                      <td key={game} className={`night__cell ${Math.abs(off) > 1 ? 'night__cell--far' : ''}`}>
                        <span className="visually-hidden">said </span>
                        <i>{said}</i>
                        <span className="visually-hidden">, left </span>
                        <b>{left}</b>
                        <small className={off === 0 ? '' : 'night__off'}>{offCopy(off)}</small>
                      </td>
                    )
                  })}
                </tr>
              ))}
          </tbody>
        ))}
        <tfoot>
          <tr className="night__total">
            <th scope="row" colSpan={2}>
              All ten players
            </th>
            {games.map((game) => {
              const { said, left } = totalOf(players, game)
              return (
                <td key={game} className="night__cell">
                  <span className="visually-hidden">said </span>
                  <i>{said}</i>
                  <span className="visually-hidden">, left </span>
                  <b>{left}</b>
                </td>
              )
            })}
          </tr>
          <tr>
            <th scope="row" colSpan={2}>
              Off by, on average
            </th>
            {games.map((game) => (
              <td key={game}>
                <strong>{errorOf(players, [game])!.toFixed(1)}</strong>
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row" colSpan={2}>
              Taking one away per game
            </th>
            {games.map((game) => (
              <td key={game}>{oneAGameError(players, [game])}</td>
            ))}
          </tr>
        </tfoot>
      </table>
    </main>
  )
}

/** Next to that table: what it counts, its misses, and why one series is not a proof. */
export function NightNotes({ replay, players, measured }: Omit<RecapProps, 'onGame'> & { measured: Measured | null }) {
  const notPlayed = notPlayedCopy(replay)
  return (
    <section className="tally night" aria-labelledby="night-title">
      <h2 id="night-title">Said against what happened</h2>
      <p>
        <strong>Misses included.</strong> {missesCopy(replay, players)}
      </p>
      <p>
        <strong>Said</strong> comes from the games until {date(replay.nightBefore.days[1])}. <strong>Left</strong> is what
        each player really had before that game, without its bans. {notPlayed}
      </p>
      {measured && (
        <p>
          <strong>Next to a subtraction.</strong> Taking one champion away per game was off by{' '}
          {oneAGameError(players, replay.games.map((_, game) => game))} here, and by {(measured.eveOneAGame / 100).toFixed(1)}{' '}
          in the test, where the rule was off by {(measured.eve / 100).toFixed(1)}.
        </p>
      )}
      {measured && (
        <p>
          The test counts whole seasons, also series of after this one. This series is here because Replay already had
          it, and not for how it came out.
        </p>
      )}
    </section>
  )
}

interface CardProps {
  title: string
  children: ReactNode
  onClose: () => void
}

const Card = ({ title, children, onClose }: CardProps) => (
  <section className="card" aria-labelledby="card-title">
    <header className="card__head">
      <h2 id="card-title">{title}</h2>
      <button type="button" className="card__close" aria-label="Close" onClick={onClose}>
        ×
      </button>
    </header>
    <div className="card__ahead">{children}</div>
  </section>
)

/** A player the night before. No curve and no median: those of that day may know its morning. */
export function EvePlayer(props: {
  runway: Runway
  player: NightPlayer
  planner: Planner
  championName: (id: string) => string
  onClose: () => void
}) {
  const { runway, player, planner, championName, onClose } = props
  const { starter } = runway
  return (
    <Card title={`${ROLE_NAMES[starter.role]} ${starter.player}`} onClose={onClose}>
      <p>{gamesAheadCopy(player.ahead)}</p>
      {orderCopy(planner, starter, championName).map(({ title, text }) => (
        <p key={title}>
          <strong>{title}:</strong> {text}.
        </p>
      ))}
      <p>How often pros picked these champions while they were still open. {poolCopy(planner, starter)}</p>
    </Card>
  )
}

/** A champion the night before. */
export function EveChampion(props: {
  championId: string
  name: string
  runway: Runway
  planner: Planner
  games: number
  onClose: () => void
}) {
  const { championId, name, runway, planner, games, onClose } = props
  return (
    <Card title={name} onClose={onClose}>
      {spendingCopy(planner, championId, runway.starter, games).map(({ text, isMain }) => (
        <p key={text}>{isMain ? <strong>{text}</strong> : text}</p>
      ))}
    </Card>
  )
}
