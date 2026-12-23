import { LightMark } from '../../ui/LightMark.tsx'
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
  /** Where the subtraction of each player is: in a row of the runway, or only in the panel. */
  spends: 'row' | 'panel' | null
}

export function Legend({ spends }: Props) {
  return (
    <section className="legend" aria-labelledby="legend-title">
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
      {spends && (
        <p>
          <strong className="legend__spent">−1 a game</strong>
          {spends === 'panel' && ', when you press a player,'} is what would be left with one comfort pick spent
          in every game without a plan. Arithmetic, not a forecast.
        </p>
      )}
    </section>
  )
}
