import { PLACES, perGame, SIZE, type WardView } from '../../engine/vision.ts'
import { number, plural } from '../../ui/format.ts'
import { perGameCopy } from './copy.ts'

interface Props {
  id: string
  view: WardView
  /** Whose wards they are, and what the filters leave: "Summit", "blue side, whole game". */
  name: string
  filters: string
}

/** From the own base, as the map is drawn: to the right, and up. */
const positionOf = (square: number) => `Column ${(square % SIZE) + 1}, row ${Math.floor(square / SIZE) + 1}`

/** The map in words, for whoever does not use a pointer: the same numbers, square by square. */
export function SquareTable({ id, view: { own, league, more, fewer }, name, filters }: Props) {
  const mark = (square: number) =>
    more.includes(square) ? 'Clearly more' : fewer.includes(square) ? 'Clearly fewer' : ''
  return (
    // Without the focus, a keyboard could not scroll it: nothing inside can be pressed.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div id={id} className="squares" role="region" aria-label="Every square of the map" tabIndex={0}>
      <table>
        <caption>
          Control Wards of {name} per game, {filters}: {number(own.wards)} in {plural(own.games, 'game')}.
          League: {number(league.wards)} in {number(league.games)}. Column 1, row 1 is the own base, at the
          bottom left. Column {SIZE}, row {SIZE} is the enemy base.
        </caption>
        <thead>
          <tr>
            <th scope="col">Square</th>
            <th scope="col">{name}</th>
            <th scope="col">League</th>
            <th scope="col">Next to the league</th>
          </tr>
        </thead>
        {PLACES.map(({ name: place, squares }) => (
          <tbody key={place}>
            <tr>
              <th scope="rowgroup" colSpan={4} className="squares__place">
                {place[0]!.toUpperCase() + place.slice(1)}
              </th>
            </tr>
            {squares.map((square) => (
              <tr key={square} data-square={square}>
                <th scope="row">{positionOf(square)}</th>
                <td>{perGameCopy(perGame(own, [square]))}</td>
                <td>{perGameCopy(perGame(league, [square]))}</td>
                <td>{mark(square)}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  )
}
