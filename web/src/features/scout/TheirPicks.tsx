import { useMemo } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Planner } from '../../data/planner.ts'
import { playersById, type Players } from '../../data/players.ts'
import { rateOf } from '../../engine/scout.ts'
import type { Role, Starter, Team } from '../../engine/types.ts'
import { ChampionArt } from '../../ui/ChampionArt.tsx'
import { isOld, notCoveredCopy } from '../../ui/coverage.ts'
import { date, number, percent, plural, ROLE_NAMES } from '../../ui/format.ts'
import { Term } from '../../ui/Term.tsx'
import { Evidence } from '../runway/Evidence.tsx'
import { BanBlocked } from './BanBlocked.tsx'
import type { NameOf } from './copy.ts'
import type { BanToOpen } from './opening.ts'
import { picksOf, winsCopy } from './player-picks.ts'
import './TheirPicks.css'

interface Props {
  team: Team
  planner: Planner
  players: { data: Players | null; failed: boolean; load: () => void }
  nameOf: NameOf
  loadGames: Dataset['loadGames']
  onOpen: (ban: BanToOpen) => void
}

/** The five who will play, whole: up to five picks each. A habit of each player, and never one of the team. */
export function TheirPicks({ team, planner, players, nameOf, loadGames, onOpen }: Props) {
  const byId = useMemo(() => players.data && playersById(players.data), [players.data])
  const { windowDays, coverage } = planner
  return (
    <>
      <p className="sample">
        <Term id="comfort">Comfort picks</Term> of each player of {team.name} in the last {windowDays} days, on any
        team. They are habits of the player, not of {team.name}. Pros is how often that champion was picked in the
        same role. Press a champion to see in Runway what banning it would take.
      </p>
      {byId ? (
        <ul className="picks">
          {team.starters.map((starter) => (
            <PlayerColumn key={starter.role} {...{ starter, byId, planner, nameOf, loadGames, onOpen, coverage }} />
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
        <p className="sample" role="status">
          Loading the picks of the players…
        </p>
      )}
    </>
  )
}

interface ColumnProps extends Pick<Props, 'planner' | 'nameOf' | 'loadGames' | 'onOpen'> {
  starter: Starter
  byId: ReturnType<typeof playersById>
  coverage: Planner['coverage']
}

function PlayerColumn({ starter, byId, planner, nameOf, loadGames, onOpen, coverage }: ColumnProps) {
  const { role, player, playerId, lastPlayed } = starter
  const known = picksOf(starter, byId, planner)
  const listed = starter.lights.filter((light) => light.added && !light.practice)
  /** Those games say nothing of the role that they have now: they go apart, and say whose they are. */
  const isOther = known !== null && known.role !== role
  const other = isOther ? `Played as ${ROLE_NAMES[known.role]}, another role` : undefined
  const last = isOld(lastPlayed, coverage) ? `. The last one is from ${date(lastPlayed!)}` : ''
  const picks = known && (
    <ol>
      {known.picks.map(({ championId, games, wins, lastPlayed: day, league }) => (
        <Pick
          key={championId}
          {...{ championId, games, wins, league }}
          last={day}
          name={nameOf(championId)}
          total={known.games}
          playedAs={known.role}
          playerId={playerId!}
          loadGames={loadGames}
          onOpen={() => onOpen({ ban: 'us', championId, side: 'them', role })}
        />
      ))}
    </ol>
  )
  return (
    <li>
      <h3>
        <span>{ROLE_NAMES[role]}</span> {player ?? 'Open spot'}
      </h3>
      <p className="picks__sample">
        {isOther
          ? `No record as ${role}.`
          : known
          ? `${plural(known.games, 'game')}, usually as ${role}${last}.`
          : player === null
            ? 'Nobody confirmed.'
            : starter.recordedGames === 0
              ? `No games in this data. ${notCoveredCopy(coverage)}`
              : `No comfort picks in this data in the last ${planner.windowDays} days.`}
      </p>
      {isOther ? (
        <div className="picks__other" role="group" aria-label={other}>
          <h4>{other}</h4>
          <p className="picks__sample">
            {plural(known.games, 'game')}, usually as {known.role}
            {last}. They say nothing of what {player} plays as {role}.
          </p>
          {picks}
        </div>
      ) : (
        picks
      )}
      {listed.length > 0 && (
        <p className="picks__sample">On your list: {listed.map((light) => nameOf(light.championId)).join(', ')}.</p>
      )}
    </li>
  )
}

interface PickProps {
  championId: string
  name: string
  games: number
  total: number
  wins: [number, number]
  last: string
  league: [number, number]
  playedAs: Role
  playerId: string
  loadGames: Dataset['loadGames']
  onOpen: () => void
}

function Pick({ championId, name, games, total, wins, last, league, playedAs, playerId, loadGames, onOpen }: PickProps) {
  return (
    <li>
      <ChampionArt name={name} size={36} />
      <p>
        <button type="button" className="picks__champion" aria-label={`Open ${name} in Runway, as our ban`} onClick={onOpen}>
          {name}
        </button>{' '}
        <b>
          {games} of {total}
        </b>
        , <span className="picks__won">{winsCopy(wins, games)}</span>
      </p>
      <p className="picks__more">
        {percent(rateOf([games, total]))} of their games. Pros {percent(rateOf(league))} of {number(league[1])}{' '}
        {playedAs} picks. Last {date(last)}.
      </p>
      <BanBlocked championId={championId} />
      <Evidence load={loadGames} {...{ playerId, championId }} />
    </li>
  )
}
