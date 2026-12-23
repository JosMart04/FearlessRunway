import { useMemo, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Planner } from '../../data/planner.ts'
import type { Players } from '../../data/players.ts'
import type { Scout } from '../../data/scout.ts'
import type { Vision } from '../../data/vision.ts'
import { countOf, seriesOf, stagesOf } from '../../engine/scout.ts'
import type { Series } from '../../engine/series.ts'
import type { Lineups, Role, Side } from '../../engine/types.ts'
import { date, plural } from '../../ui/format.ts'
import { Changes } from './Changes.tsx'
import { Continuity } from './Continuity.tsx'
import { answerCopy, continuityCopy, isAssigned, leagueCopy, noTendencyCopy, visionCopy } from './copy.ts'
import { EvidencePanel, type Asked } from './EvidencePanel.tsx'
import { FirstSelectionPart, TeamPlaces } from './FirstSelection.tsx'
import { Fold } from './Fold.tsx'
import { Objectives } from './Objectives.tsx'
import type { BanToOpen } from './opening.ts'
import { Squeeze } from './Squeeze.tsx'
import { Stages } from './Stages.tsx'
import { subjectOf, type Subject } from './subject.ts'
import { Tendencies } from './Tendencies.tsx'
import { TheirPicks } from './TheirPicks.tsx'
import { VisionMap } from './VisionMap.tsx'
import './Report.css'

export interface ReportProps {
  scout: Scout
  planner: Planner
  lineups: Lineups
  teams: Record<Side, number>
  series: Series
  game: number
  onGame: (game: number) => void
  onOpen: (ban: BanToOpen) => void
  onFill: (role: Role) => void
  loadVision: () => Promise<Vision>
  players: { data: Players | null; failed: boolean; load: () => void }
  loadGames: Dataset['loadGames']
}

/** What a coach needs of the opponent: both questions answered first, and the detail under each. */
export function Report(props: ReportProps) {
  const { scout, planner, lineups, teams, series, game, onGame, onOpen, onFill, loadVision } = props
  const { players, loadGames } = props
  const [them, us] = useMemo(
    () => [subjectOf('them', scout, lineups, teams), subjectOf('us', scout, lineups, teams)] as const,
    [scout, lineups, teams],
  )
  const { team } = them
  const [asked, setAsked] = useState<Asked | null>(null)
  const names = useMemo(
    () => new Map(planner.champions.map((champion) => [champion.id, champion.name])),
    [planner],
  )
  const nameOf = (championId: string) => names.get(championId) ?? 'an unknown champion'
  const [oldest, newest] = [team.games[0], team.games.at(-1)]

  const questions = (subject: Subject, nested: boolean) => {
    const stages = stagesOf(subject.team)
    return (
      <div className="report__questions">
        <Tendencies
          {...{ scout, subject, nameOf, nested, onOpen }}
          onEvidence={(tendency) => setAsked({ subject, kind: 'tendency', tendency })}
        />
        <Stages
          {...{ scout, subject, stages, nested }}
          onEvidence={(index) => setAsked({ subject, kind: 'stage', index, stage: stages[index]! })}
        />
      </div>
    )
  }
  const objectives = (subject: Subject, nested: boolean) => (
    <Objectives
      {...{ subject, nested }}
      onEvidence={(objective) => setAsked({ subject, kind: 'objective', objective })}
    />
  )

  const strongest = us.team.tendencies.find((one) => one.strength === 'strong' && !isAssigned(one))
  const seen = strongest
    ? `${answerCopy(us.team.name, strongest, countOf(strongest), nameOf)} ${countOf(strongest).join(' of ')} games. ${leagueCopy(strongest.league)}.`
    : (noTendencyCopy(us.team, scout)?.title ?? '')
  const vision = visionCopy(team) ?? {
    title: `Where the players of ${team.name} place Control Wards.`,
    detail: 'It has no games as a team: the map has each player on their last one.',
  }

  return (
    <main className="report">
      <header className="report__head">
        <h1>
          {team.name}, {scout.league}
        </h1>
        {oldest && newest && (
          <p>
            {plural(team.games.length, 'game')} in {seriesOf(team)} series, {date(oldest[0])} to{' '}
            {date(newest[0])}.{' '}
            <button
              type="button"
              className="link"
              onClick={() => document.getElementById('starters')?.scrollIntoView({ block: 'start' })}
            >
              {continuityCopy(team, scout).title.replace(/\.$/, '')}
            </button>
          </p>
        )}
      </header>
      {questions(them, false)}
      <Changes
        {...{ scout, nameOf }}
        subject={them}
        onEvidence={(tendency) => setAsked({ subject: them, kind: 'tendency', tendency })}
      />
      <TheirPicks team={lineups.them} {...{ planner, players, nameOf, loadGames, onOpen }} />
      <Squeeze {...{ series, lineups, planner, game, onGame, nameOf, onOpen, onFill }} />
      <FirstSelectionPart
        {...{ scout }}
        subject={them}
        onEvidence={(one) => setAsked({ subject: them, kind: 'selection', ...one })}
      />
      <Continuity scout={scout} team={team} lineup={lineups.them} planner={planner} />
      {objectives(them, false)}
      <Fold title={vision.title} detail={vision.detail} action="Open the map">
        {() => (
          <VisionMap
            load={loadVision}
            index={teams.them}
            team={lineups.them}
            planner={planner}
            league={scout.league}
          />
        )}
      </Fold>
      <Fold title="What they see in us" detail={seen} action="Open our report">
        {() => (
          <div className="report__us">
            {questions(us, true)}
            {objectives(us, true)}
            <div className="choice">
              <h3 className="question__title">Where we end up: side and draft order</h3>
              <TeamPlaces
                {...{ scout }}
                subject={us}
                onEvidence={(one) => setAsked({ subject: us, kind: 'selection', ...one })}
              />
            </div>
          </div>
        )}
      </Fold>
      <EvidencePanel {...{ asked, scout, nameOf, onOpen }} onClose={() => setAsked(null)} />
    </main>
  )
}
