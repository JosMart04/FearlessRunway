import { useMemo, useState } from 'react'
import type { Dataset } from '../../data/load.ts'
import type { Planner } from '../../data/planner.ts'
import type { Players } from '../../data/players.ts'
import type { Scout, Tendency } from '../../data/scout.ts'
import type { Vision } from '../../data/vision.ts'
import { countOf, seriesOf, stagesOf } from '../../engine/scout.ts'
import type { Series } from '../../engine/series.ts'
import type { Lineups, Role, Side } from '../../engine/types.ts'
import { daysCopy, plural } from '../../ui/format.ts'
import { Changes } from './Changes.tsx'
import { Continuity } from './Continuity.tsx'
import { BansInBrief, PicksInBrief, ShortestInBrief } from './Brief.tsx'
import { answerCopy, continuityCopy, isAssigned, leagueCopy, noTendencyCopy, visionCopy } from './copy.ts'
import { EvidencePanel, type Asked } from './EvidencePanel.tsx'
import { FirstSelectionPart, TeamPlaces } from './FirstSelection.tsx'
import { Fold } from './Fold.tsx'
import { Objectives } from './Objectives.tsx'
import { BlockedContext } from './blocked.ts'
import type { NameOfPick } from '../runway/real-copy.ts'
import { blockedBanCopy, type BanToOpen } from './opening.ts'
import { Squeeze } from './Squeeze.tsx'
import { Stages, StagesAnswer, StagesTable } from './Stages.tsx'
import { subjectOf, type Subject } from './subject.ts'
import { restCopy, Tendencies, TendencyAnswer, TendencyRest } from './Tendencies.tsx'
import { TheirPicks } from './TheirPicks.tsx'
import { VisionMap } from './VisionMap.tsx'
import './Report.css'

/** The way down from the first line: it opens the part, and leaves the keyboard on it. */
const toStarters = () => {
  const part = document.getElementById('starters') as HTMLDetailsElement | null
  if (!part) return
  part.open = true
  part.scrollIntoView({ block: 'start' })
  part.querySelector('summary')?.focus({ preventScroll: true })
}

export interface ReportProps {
  scout: Scout
  planner: Planner
  lineups: Lineups
  teams: Record<Side, number>
  series: Series
  /** Who makes each pick of the plan. */
  who: NameOfPick
  game: number
  onGame: (game: number) => void
  onOpen: (ban: BanToOpen) => void
  /** Opens a runway of theirs, in the game of the plan that is open. */
  onLane: (role: Role) => void
  onFill: (role: Role) => void
  loadVision: () => Promise<Vision>
  players: { data: Players | null; failed: boolean; load: () => void }
  loadGames: Dataset['loadGames']
}

/**
 * What goes to the meeting first, in one screen: both questions answered, what their players pick, what they
 * ban of ours and their shortest runway. Everything else waits under it, one line for each part.
 */
export function Report(props: ReportProps) {
  const { scout, planner, lineups, teams, series, who, game, onGame, onOpen, onLane, onFill, loadVision } = props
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

  /** What each part of a report needs, of theirs and of ours. */
  const partsOf = (subject: Subject) => {
    const stages = stagesOf(subject.team)
    return {
      tendencies: {
        scout,
        subject,
        nameOf,
        onOpen,
        onEvidence: (tendency: Tendency) => setAsked({ subject, kind: 'tendency', tendency }),
      },
      stages: {
        scout,
        subject,
        stages,
        onEvidence: (index: number) => setAsked({ subject, kind: 'stage', index, stage: stages[index]! }),
      },
    }
  }
  const theirs = partsOf(them)
  const ours = partsOf(us)
  const rest = restCopy(team)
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
    <BlockedContext value={(championId, short) => blockedBanCopy(championId, series, game, short)}>
      <main className="report">
        <header className="report__head">
          <h1>
            {team.name}, {scout.league}
          </h1>
          {oldest && newest && (
            <p>
              {plural(team.games.length, 'game')} in {seriesOf(team)} series, {daysCopy(oldest[0], newest[0], scout.league)}.{' '}
              <button
                type="button"
                className="link"
                onClick={toStarters}
              >
                {continuityCopy(team, scout).title.replace(/\.$/, '')}
              </button>
            </p>
          )}
        </header>
        <div className="report__questions">
          <TendencyAnswer {...theirs.tendencies} />
          <StagesAnswer {...theirs.stages} />
        </div>
        <PicksInBrief team={lineups.them} {...{ planner, players, nameOf, onOpen }} />
        <div className="brief__pair">
          <BansInBrief {...theirs.tendencies} />
          <ShortestInBrief {...{ series, lineups, planner, game, onLane }} />
        </div>

        {rest && (
          <Fold title="Everything that repeats" detail={rest} action="See them all">
            {() => <TendencyRest {...theirs.tendencies} />}
          </Fold>
        )}
        {team.games.length > 0 && (
          <Fold
            title="Their draft, game by game"
            detail="Comfort picks, first pick and last pick of each stage, next to the league."
            action="See the numbers"
          >
            {() => <StagesTable {...theirs.stages} />}
          </Fold>
        )}
        <Changes
          {...{ scout, nameOf }}
          subject={them}
          onEvidence={theirs.tendencies.onEvidence}
        />
        <Fold
          title="What their players pick, in full"
          detail="Up to five champions each, with the last day and every game behind them."
          action="See the whole list"
        >
          {() => <TheirPicks team={lineups.them} {...{ planner, players, nameOf, loadGames, onOpen }} />}
        </Fold>
        <Fold
          title="Where can we squeeze them?"
          detail={`What each champion would take from them in Game ${game + 1}, and what it would cost us.`}
          action="See the champions"
        >
          {() => <Squeeze {...{ series, lineups, planner, game, onGame, nameOf, who, onOpen, onFill }} />}
        </Fold>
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
              <div className="report__questions">
                <Tendencies {...ours.tendencies} nested />
                <Stages {...ours.stages} nested />
              </div>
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
    </BlockedContext>
  )
}
