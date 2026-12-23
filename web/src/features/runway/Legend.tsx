import type { Planner } from '../../data/planner.ts'
import { LightMark } from '../../ui/LightMark.tsx'
import { LookAheadNote } from './LookAheadNote.tsx'
import './Legend.css'

const STATES = [
  {
    mark: <LightMark state={{ kind: 'available' }} />,
    name: 'Available',
    meaning: 'A comfort pick: 2 or more pro games on it in the last 365 days.',
  },
  {
    mark: <LightMark state={{ kind: 'available' }} contested />,
    name: 'Contested',
    meaning: 'Available, and a comfort pick for both teams.',
  },
  {
    mark: <LightMark state={{ kind: 'picked' }} />,
    name: 'Picked',
    meaning: "This player's pick in this game.",
  },
  {
    mark: <LightMark state={{ kind: 'used', game: 0 }} />,
    name: 'Used',
    meaning: 'Played in the game shown inside. Gone for both teams from then on.',
  },
  {
    mark: <LightMark state={{ kind: 'banned' }} />,
    name: 'Banned',
    meaning: 'Out for this game only.',
  },
  {
    mark: <LightMark state={{ kind: 'available' }} added />,
    name: 'Yours',
    meaning: 'A champion you added. A small diamond next to a light is your highlight; a hollow one, a champion you removed.',
  },
]

interface Props {
  /** Without the numbers of Look ahead, as in a replay, nothing is said of them. */
  planner: Planner
  /** In a game to come, how Look ahead counts goes first. */
  isLater: boolean
}

export function Legend({ planner, isLater }: Props) {
  return (
    <section className="legend" aria-labelledby="legend-title">
      {isLater && <LookAheadNote planner={planner} />}
      <h2 id="legend-title">How to read the lights</h2>
      <dl>
        {STATES.map(({ mark, name, meaning }) => (
          <div key={name} className="legend__row">
            {mark}
            <dt>{name}</dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
      <p>
        The big number is how many comfort picks a role can choose from. Once it picks, it stays at what it
        had. The small row follows it from game to game:{' '}
        <span className="legend__low">3 or 4</span> is low,{' '}
        <span className="legend__critical">0 to 2</span> is critical.
      </p>
    </section>
  )
}
