import { useContext, type ReactNode } from 'react'
import { SIDES, type Side } from '../engine/types.ts'
import { HelpContext } from './help.ts'
import { addressOf, SCREENS, type Screen } from './useScreen.ts'
import './TopBar.css'

interface Props {
  screen: Screen
  /** The teams of the plan. Left out where they do not apply. */
  matchup?: {
    teams: { name: string }[]
    /** Position of each team in the list. */
    selected: Record<Side, number>
    onTeam: (side: Side, index: number) => void
  }
  /** Next to the teams, and at the end. */
  children?: ReactNode
  tools?: ReactNode
}

/** Over the bar with one key, for whoever goes through the page with the keyboard. */
const skip = () => {
  const main = document.querySelector('main')
  main?.setAttribute('tabindex', '-1')
  main?.focus()
}

/** The same on every screen: where we are and who plays. */
export function TopBar({ screen, matchup, children, tools }: Props) {
  const help = useContext(HelpContext)
  return (
    <header className="bar">
      <button type="button" className="button bar__skip" onClick={skip}>
        Skip to the content
      </button>
      <p className="bar__brand">FearlessRunway</p>
      <nav className="bar__screens" aria-label="Screens">
        {Object.entries(SCREENS).map(([id, name]) => (
          <a key={id} href={addressOf(id as Screen)} aria-current={id === screen ? 'page' : undefined}>
            {name}
          </a>
        ))}
      </nav>
      <div className="bar__matchup">
        {matchup && SIDES.map((side) => (
          <label key={side} className={`bar__team bar__team--${side}`}>
            <span>{side === 'us' ? 'Us' : 'Opponent'}</span>
            <select
              value={matchup.selected[side]}
              onChange={(event) => matchup.onTeam(side, Number(event.target.value))}
            >
              {matchup.teams.map((team, index) => (
                <option key={team.name} value={index}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>
        ))}
        {children}
      </div>
      {tools && <div className="bar__tools">{tools}</div>}
      {help && (
        <button type="button" className="button bar__help" onClick={help.open}>
          Help
        </button>
      )}
    </header>
  )
}
