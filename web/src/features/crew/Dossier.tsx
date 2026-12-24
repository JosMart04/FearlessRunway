import { useMemo, useRef, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { PlayedChampion, Players } from '../../data/players.ts'
import type { Crew, Edit } from '../../engine/crew.ts'
import { hasList, recordOf } from '../../engine/runway.ts'
import type { Light, Role, Side, Starter } from '../../engine/types.ts'
import { date, plural, ROLE_NAMES } from '../../ui/format.ts'
import { LightMark } from '../../ui/LightMark.tsx'
import { changesCopy, gamesCopy, nameOfStarter } from '../pool/copy.ts'
import { PoolActions } from '../pool/PoolActions.tsx'
import { PoolSearch } from '../pool/PoolSearch.tsx'
import { GameList } from '../runway/Evidence.tsx'
import { undecidedCopy } from '../scout/player-picks.ts'
import { recordCopy } from './copy.ts'
import { PlayerSearch } from './PlayerSearch.tsx'

interface Props {
  side: Side
  team: string
  role: Role
  starter: Starter
  dataset: Dataset
  players: { data: Players | null; failed: boolean; load: () => void }
  crew: Crew
  championName: (id: string) => string
  onEdit: (championId: string, edit: Edit) => void
  onRestore: () => void
  onCrew: (crew: Crew) => void
}

/** One player: what the record holds, and what the coach says over it. */
export function Dossier(props: Props) {
  const { side, team, role, starter, dataset, players, crew, championName } = props
  const { onEdit, onRestore, onCrew } = props
  const { planner } = dataset
  const { lights, removed = [], playerId } = starter
  const box = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)
  const player = players.data?.players.find(({ id }) => id === playerId)
  const played = useMemo(
    () => new Map(player?.champions.map((champion) => [champion.championId, champion])),
    [player],
  )
  const name = nameOfStarter(starter)
  const changes = changesCopy(starter)
  const elsewhere = recordOf(starter) === 'new-role' ? (player?.champions ?? []) : []
  const leagues = (champion: PlayedChampion | undefined) =>
    champion?.leagues.map((index) => players.data!.leagues[index]).join(', ')

  const row = (light: Light, kind: 'pool' | 'removed' | 'elsewhere') => (
    <PoolRow
      key={light.championId}
      {...{ light, kind, onEdit, playerId }}
      name={championName(light.championId)}
      champion={played.get(light.championId)}
      leagues={leagues(played.get(light.championId))}
      loadGames={dataset.loadGames}
    />
  )
  const head = (
    <li className="record__head" aria-hidden="true">
      <span />
      <span>Champion</span>
      <span>Games</span>
      <span>Won</span>
      <span>Last</span>
      <span>League</span>
      <span />
    </li>
  )

  return (
    <section id="player" className={`dossier dossier--${side}`} aria-labelledby="player-title">
      <header className="dossier__head">
        <div>
          <p className="dossier__role">
            {team}, {ROLE_NAMES[role]}
            {starter.changed && <span> · Changed by you</span>}
          </p>
          <h2 id="player-title">{starter.player ?? 'Open spot'}</h2>
          <p>{recordCopy(starter, planner.coverage)}</p>
        </div>
        {players.data ? (
          <PlayerSearch
            {...{ planner, crew, team, role }}
            players={players.data}
            onChange={(next, said) => {
              onCrew(next)
              setMessage(said)
            }}
          />
        ) : (
          <p className="dossier__wait" role={players.failed ? 'alert' : 'status'}>
            {players.failed ? (
              <>
                Wins, leagues and other players could not be loaded.{' '}
                <button type="button" className="link" onClick={players.load}>
                  Try again
                </button>
              </>
            ) : (
              'Loading the players…'
            )}
          </p>
        )}
      </header>
      <p className="dossier__message" role="status">
        {message}
      </p>

      <div className={`dossier__pool ${lights.length + removed.length === 0 ? 'dossier__pool--empty' : ''}`}>
        <h3>
          {lights.length === 0 ? 'No champions for this runway yet' : `${plural(lights.length, 'champion')} for ${name}`}
        </h3>
        {lights.length + removed.length === 0 && (
          <p className="dossier__empty">
            {starter.player === null
              ? 'When you know who plays here, add the champions they play.'
              : `Add the champions you know ${starter.player} plays as ${role}. Each one lights the runway as a diamond.`}
          </p>
        )}
        <PoolSearch ref={box} {...{ starter, onEdit }} champions={planner.champions} />
      </div>
      {lights.length + removed.length > 0 && (
        <ul className="record">
          {[...lights, ...removed].some((light) => light.games !== null) && head}
          {lights.map((light) => row(light, 'pool'))}
          {removed.map((light) => row(light, 'removed'))}
        </ul>
      )}
      {changes && (
        <p className="dossier__yours">
          Your notes on {name}: {changes}.{' '}
          <button type="button" className="link" onClick={onRestore}>
            Restore only {name}
          </button>
        </p>
      )}
      {elsewhere.length > 0 && (
        <details className="roles" open={!hasList(starter)}>
          <summary>
            {plural(elsewhere.length, 'comfort pick')} as {starter.recordedRole}, which light nothing here
          </summary>
          <ul className="record record--dark">
            {head}
            {elsewhere.map((champion) => row(champion, 'elsewhere'))}
          </ul>
        </details>
      )}
      {lights.length > 0 && (
        <p className="dossier__note">
          Highlight puts a small diamond next to a champion in Runway, Scout and here, to find it at a glance. It
          changes no number.
        </p>
      )}
      {(lights.some((light) => light.games !== null) || elsewhere.length > 0) && (
        <p className="dossier__note">
          Comfort picks: two or more pro games in the last 365 days. Won counts games with a valid
          result. Across a league, half of them are won by definition.
        </p>
      )}
    </section>
  )
}

interface RowProps {
  light: Light
  kind: 'pool' | 'removed' | 'elsewhere'
  name: string
  champion: PlayedChampion | undefined
  leagues: string | undefined
  playerId: string | null
  loadGames: Dataset['loadGames']
  onEdit: (championId: string, edit: Edit) => void
}

function PoolRow({ light, kind, name, champion, leagues, playerId, loadGames, onEdit }: RowProps) {
  const [open, setOpen] = useState(false)
  const { championId, games, lastPlayed } = light
  const removed = kind === 'removed'
  return (
    <li className={removed ? 'record__removed' : undefined}>
      <LightMark
        state={{ kind: 'available' }}
        added={light.added}
        practice={light.practice}
        marked={light.marked}
        removed={removed}
        dark={kind === 'elsewhere'}
      />
      <strong>
        {name}
        {light.marked && <span className="visually-hidden">, highlighted by you</span>}
      </strong>
      {games === null || lastPlayed === null ? (
        <span className="record__yours">{gamesCopy(light)}</span>
      ) : (
        <span className="record__stats">
          <span>
            <button
              type="button"
              className="proof"
              aria-expanded={open}
              aria-label={`${plural(games, 'game')}, see them`}
              onClick={() => setOpen(!open)}
            >
              {games}
            </button>
          </span>
          <span>{champion && `${champion.wins[0]} of ${champion.wins[1]}${undecidedCopy(champion.wins[1], games)}`}</span>
          <span>{date(lastPlayed)}</span>
          <span>{leagues}</span>
        </span>
      )}
      {kind === 'elsewhere' ? (
        <span />
      ) : (
        <span className="record__actions">
          {removed && <small>Removed by you</small>}
          <PoolActions {...{ light, removed, name, onEdit }} />
        </span>
      )}
      {open && playerId && (
        <div className="record__games">
          <GameList load={loadGames} {...{ playerId, championId }} />
        </div>
      )}
    </li>
  )
}
