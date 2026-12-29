import { useMemo } from 'react'
import type { Planner } from '../../data/planner.ts'
import { playersById, type Players } from '../../data/players.ts'
import type { Scout, Tendency } from '../../data/scout.ts'
import { countOf, rateOf } from '../../engine/scout.ts'
import type { Series } from '../../engine/series.ts'
import { squeezeOf } from '../../engine/squeeze.ts'
import { otherSide, type Role, type Starter, type Team } from '../../engine/types.ts'
import { ChampionArt } from '../../ui/ChampionArt.tsx'
import { isOld, notCoveredCopy } from '../../ui/coverage.ts'
import { dayOf, number, percent, plural, ROLE_NAMES } from '../../ui/format.ts'
import { Term } from '../../ui/Term.tsx'
import { baselineCopy } from '../runway/copy.ts'
import { BanBlocked } from './BanBlocked.tsx'
import {
  bannedLights,
  halvesCopy,
  lightsBannedCopy,
  shortestRival,
  squeezeAnswerCopy,
  squeezeCurveCopy,
  squeezeOthersCopy,
  type NameOf,
} from './copy.ts'
import type { BanToOpen } from './opening.ts'
import { firstPicks, picksOf, picksOfEachRole, wonCopy, type PlayerPick } from './player-picks.ts'
import type { Subject } from './subject.ts'
import './Brief.css'

type OnOpen = (ban: BanToOpen) => void

interface PicksProps {
  team: Team
  planner: Planner
  players: { data: Players | null; failed: boolean; load: () => void }
  nameOf: NameOf
  onOpen: OnOpen
}

/** What goes to the meeting of their players: the first three of each one, and who has as many games as the third. */
export function PicksInBrief({ team, planner, players, nameOf, onOpen }: PicksProps) {
  const byId = useMemo(() => players.data && playersById(players.data), [players.data])
  const picks = picksOfEachRole(planner)
  return (
    <section className="brief__picks" aria-labelledby="brief-picks">
      <header className="brief__head">
        <h2 id="brief-picks" className="question__title">
          What do their players pick?
        </h2>
        <p>
          Last {planner.windowDays} days, any team. Pros: share of {picks === null ? 'the' : number(picks)} picks in that
          role. Press one to try our ban.
        </p>
      </header>
      {byId ? (
        <ul className="brief__players">
          {team.starters.map((starter) => (
            <PlayerInBrief key={starter.role} isSaid={picks !== null} {...{ starter, byId, planner, nameOf, onOpen }} />
          ))}
        </ul>
      ) : players.failed ? (
        <p className="sample" role="alert">
          The picks of the players could not be loaded.{' '}
          <button type="button" className="link" onClick={players.load}>
            Try again
          </button>
        </p>
      ) : (
        <p className="sample brief__waiting" role="status">
          Loading the picks of the players…
        </p>
      )}
    </section>
  )
}

interface PlayerProps extends Pick<PicksProps, 'planner' | 'nameOf' | 'onOpen'> {
  starter: Starter
  byId: NonNullable<ReturnType<typeof playersById>>
  /** The line of the title has the picks behind every percentage of the pros. */
  isSaid: boolean
}

function PlayerInBrief({ starter, byId, planner, isSaid, nameOf, onOpen }: PlayerProps) {
  const { role, player, lastPlayed } = starter
  const known = picksOf(starter, byId, planner)
  /** Picks of another role say nothing of this one: here they are left out, and the whole list has them apart. */
  const isOther = known !== null && known.role !== role
  const { first, level } = known && !isOther ? firstPicks(known.all) : { first: [], level: [] }
  const open = (championId: string) => onOpen({ ban: 'us', championId, side: 'them', role })
  const sample = isOther
    ? `No record as ${role}. ${plural(known.games, 'game')} as ${known.role}.`
    : known
      ? `${plural(known.games, 'game')}${isOld(lastPlayed, planner.coverage) ? `, to ${dayOf(lastPlayed!)}` : ''}`
      : player === null
        ? 'Nobody confirmed.'
        : starter.recordedGames === 0
          ? `No games in this data. ${notCoveredCopy(planner.coverage)}`
          : `No comfort picks in this data in the last ${planner.windowDays} days.`
  return (
    <li>
      <h3>
        <span>{ROLE_NAMES[role]}</span> {player ?? 'Open spot'}
      </h3>
      <p className="brief__sample">{sample}</p>
      {first.length > 0 && (
        <ol>
          {first.map((pick) => (
            <PickInBrief
              key={pick.championId}
              pick={pick}
              name={nameOf(pick.championId)}
              isSaid={isSaid}
              onOpen={() => open(pick.championId)}
            />
          ))}
        </ol>
      )}
      {level.length > 0 && (
        <p className="brief__level">
          Tied:{' '}
          {level.map(({ championId }, index) => (
            <span key={championId}>
              {index > 0 && ', '}
              <button
                type="button"
                className="link"
                aria-label={`Open ${nameOf(championId)} in Runway, as our ban`}
                onClick={() => open(championId)}
              >
                {nameOf(championId)}
              </button>{' '}
              <BanBlocked championId={championId} short />
            </span>
          ))}
        </p>
      )}
    </li>
  )
}

interface PickProps {
  pick: PlayerPick
  name: string
  isSaid: boolean
  onOpen: () => void
}

/** The games of the player are under the name, and the ones of the pros in the line of the title. */
function PickInBrief({ pick: { championId, games, wins, league }, name, isSaid, onOpen }: PickProps) {
  return (
    <li className="stretched">
      <ChampionArt name={name} size={40} />
      <p>
        <button type="button" className="brief__champion" aria-label={`Open ${name} in Runway, as our ban`} onClick={onOpen}>
          {name}
        </button>{' '}
        <b>{plural(games, 'game')}</b>
        <small>
          {wonCopy(wins, games)} Pros {percent(rateOf(league))}
          {!isSaid && ` of ${number(league[1])}`}
        </small>
        <BanBlocked championId={championId} short />
      </p>
    </li>
  )
}

interface BansProps {
  scout: Scout
  subject: Subject
  nameOf: NameOf
  onEvidence: (ban: Tendency) => void
  onOpen: OnOpen
}

/** Comfort picks of ours that they banned more than the league, one in each line. */
export function BansInBrief({ scout, subject, nameOf, onEvidence, onOpen }: BansProps) {
  const { side, team, reader } = subject
  const lights = bannedLights(team, reader)
  const isEnough = team.games.length >= scout.rule.games
  const { games, times, points } = scout.rule
  return (
    <section className="lights brief__bans" aria-labelledby="brief-bans">
      <header className="brief__head">
        <h2 id="brief-bans" className="question__title">
          Which of our comfort picks do they ban?
        </h2>
        <p>
          {isEnough
            ? lights.length > 0
              ? `${points}+ points over the league.`
              : lightsBannedCopy(team, reader, scout, 0)
            : `${team.name} has ${plural(team.games.length, 'game')} in the ${scout.league}: not enough to say what it bans.`}
        </p>
      </header>
      {isEnough && lights.length > 0 && (
        <>
          <ul>
            {lights.map(({ ban, holder }) => {
              const name = nameOf(ban.subject)
              const [seen, total] = countOf(ban)
              return (
                <li key={ban.subject} className="stretched">
                  <span className="lights__who">
                    <ChampionArt name={name} size={28} />
                    <strong>{name}</strong> {holder.player}
                    {holder.games === null && ' (your list)'}
                    <BanBlocked championId={ban.subject} short />
                  </span>
                  <span>
                    {percent(rateOf([seen, total]))},{' '}
                    <button type="button" className="proof" aria-label={`${seen}, see these games`} onClick={() => onEvidence(ban)}>
                      {seen}
                    </button>{' '}
                    of {total}
                  </span>
                  <span>
                    League {percent(rateOf(ban.league))} of {ban.league[1]}
                  </span>
                  <button
                    type="button"
                    className="link lights__open"
                    aria-label={`Open ${name} in Runway`}
                    onClick={() => onOpen({ ban: side, championId: ban.subject, side: otherSide(side), role: holder.role })}
                  >
                    Open
                  </button>
                </li>
              )
            })}
          </ul>
          <details className="roles">
            <summary>By half of the season</summary>
            <ul className="brief__halves">
              {lights.map(({ ban }) => (
                <li key={ban.subject}>
                  <strong>{nameOf(ban.subject)}</strong> {halvesCopy(ban, team, scout)}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
      {isEnough && lights.length === 0 && (
        <details className="roles">
          <summary>What it looks at</summary>
          <p>
            Every champion that {team.name} could ban in {games} games or more, and banned {times} times or more and{' '}
            {points} points over the league. None of them is a comfort pick of {reader.name}.
          </p>
        </details>
      )}
    </section>
  )
}

interface ShortestProps {
  series: Series
  lineups: Record<'us' | 'them', Team>
  planner: Planner
  game: number
  onLane: (role: Role) => void
}

/** The runway where one option less weighs more, in the game of the plan that is open. */
export function ShortestInBrief({ series, lineups, planner, game, onLane }: ShortestProps) {
  const report = useMemo(() => squeezeOf(series, lineups, game, planner.curve), [series, lineups, game, planner])
  const others = squeezeOthersCopy(report)
  const shortest = shortestRival(report)
  const one = shortest && report.runways.find(({ runway }) => runway === shortest.runway)
  return (
    <section className="brief__shortest" aria-labelledby="brief-shortest">
      <header className="brief__head">
        <h2 id="brief-shortest" className="question__title">
          Which of their runways is shortest?
        </h2>
        <p>
          By <Term id="comfort">comfort picks</Term> left in your series.
        </p>
      </header>
      <p className="brief__answer">{squeezeAnswerCopy(report, lineups.them.name, game, true)}</p>
      {others !== '' && <p className="caution">{others}</p>}
      {shortest && one && (
        <>
          <p className="sample">
            {shortest.runway.starter.player}, {plural(shortest.runway.starter.windowGames, 'game')}.{' '}
            {baselineCopy(shortest.runway.starter.role, planner, false)}
          </p>
          <p className="brief__curve">{squeezeCurveCopy(one, true)}</p>
          <button type="button" className="button button--small" onClick={() => onLane(shortest.runway.starter.role)}>
            Open {ROLE_NAMES[shortest.runway.starter.role]} in Runway
          </button>
        </>
      )}
    </section>
  )
}
