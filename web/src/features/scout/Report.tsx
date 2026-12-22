import { useMemo, useState } from 'react'
import type { Planner } from '../../data/planner.ts'
import type { Scout } from '../../data/scout.ts'
import { seriesOf, stagesOf } from '../../engine/scout.ts'
import type { Lineups, Side } from '../../engine/types.ts'
import { date, plural } from '../../ui/format.ts'
import type { Focus } from '../runway/focus.ts'
import { Continuity } from './Continuity.tsx'
import { continuityCopy } from './copy.ts'
import { EvidencePanel, type Asked } from './EvidencePanel.tsx'
import { Objectives } from './Objectives.tsx'
import { Stages } from './Stages.tsx'
import { Tendencies } from './Tendencies.tsx'
import './Report.css'

export interface ReportProps {
  scout: Scout
  planner: Planner
  lineups: Lineups
  teams: Record<Side, number>
  onOpen: (focus: Focus) => void
}

/** What a coach needs of the opponent: both questions answered first, and the detail under each. */
export function Report({ scout, planner, lineups, teams, onOpen }: ReportProps) {
  const team = scout.teams[teams.them]!
  const [asked, setAsked] = useState<Asked | null>(null)
  const stages = useMemo(() => stagesOf(team), [team])
  const names = useMemo(
    () => new Map(planner.champions.map((champion) => [champion.id, champion.name])),
    [planner],
  )
  const nameOf = (championId: string) => names.get(championId) ?? 'an unknown champion'
  const [oldest, newest] = [team.games[0], team.games.at(-1)]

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
      <div className="report__questions">
        <Tendencies
          scout={scout}
          team={team}
          lineups={lineups}
          nameOf={nameOf}
          onEvidence={(tendency) => setAsked({ kind: 'tendency', tendency })}
          onOpen={onOpen}
        />
        <Stages
          scout={scout}
          team={team}
          stages={stages}
          onEvidence={(stage) => setAsked({ kind: 'stage', stage })}
        />
      </div>
      <Continuity scout={scout} team={team} lineup={lineups.them} planner={planner} />
      <Objectives team={team} onEvidence={(objective) => setAsked({ kind: 'objective', objective })} />
      <EvidencePanel
        asked={asked}
        scout={scout}
        team={team}
        stages={stages}
        lineups={lineups}
        us={teams.us}
        nameOf={nameOf}
        onOpen={onOpen}
        onClose={() => setAsked(null)}
      />
    </main>
  )
}
