import { LightMark } from '../../ui/LightMark.tsx'
import './Legend.css'

const STATES = [
  {
    mark: <LightMark state={{ kind: 'available' }} />,
    name: 'Available',
    meaning: 'A comfort pick: played in 2 or more pro games in the last 365 days.',
  },
  {
    mark: <LightMark state={{ kind: 'available' }} contested />,
    name: 'Contested',
    meaning: 'Available, and a comfort pick for both teams.',
  },
  {
    mark: <LightMark state={{ kind: 'used', game: 0 }} />,
    name: 'Used',
    meaning: 'Played in the game shown inside. Gone for both teams for the rest of the series.',
  },
  {
    mark: <LightMark state={{ kind: 'banned' }} />,
    name: 'Banned',
    meaning: 'Out for this game only.',
  },
]

export function Legend() {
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
        The big number is how many comfort picks a role can choose from in this game. The row of
        numbers near the center follows it from game to game: <span className="legend__low">3 or 4</span>{' '}
        is low, <span className="legend__critical">0 to 2</span> is critical.
      </p>
    </section>
  )
}
