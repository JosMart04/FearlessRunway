import { perGame, SIZE, type WardView } from '../../engine/vision.ts'
import { perGameCopy } from './copy.ts'

interface Props {
  view: WardView
  /** Only the squares that stand out over or under the league. */
  difference: boolean
  pointed: number[]
  onPoint: (squares: number[]) => void
}

const SQUARE = 100
const at = (square: number) => ({
  x: (square % SIZE) * SQUARE,
  y: (SIZE - 1 - Math.floor(square / SIZE)) * SQUARE,
})
/** Numbers only on the brightest squares. The list next to the map has the rest. */
const LABELS = 4
/** Below this share of the brightest square there is no light, only the map. */
const DARK = 0.04

/**
 * Our own drawing of the Rift: three lanes, the river and its two pits. Wards are squares as coarse
 * as the data: brighter where there are more.
 */
export function RiftMap({ view, difference, pointed, onPoint }: Props) {
  const { own, more, fewer } = view
  const highest = Math.max(...own.squares, 1)
  const labelled = own.squares
    .map((wards, square) => ({ wards, square }))
    .toSorted((a, b) => b.wards - a.wards)
    .slice(0, LABELS)
    .map(({ square }) => square)
  const text = (square: number) => perGameCopy(perGame(own, [square]))

  return (
    <svg className="rift" viewBox="0 0 1000 1000" aria-hidden="true" onPointerLeave={() => onPoint([])}>
      <clipPath id="rift-edge">
        <rect width="1000" height="1000" rx="28" />
      </clipPath>
      <rect className="rift__ground" width="1000" height="1000" rx="28" />
      <path
        className="rift__river"
        clipPath="url(#rift-edge)"
        d="M-60 -40C200 170 330 330 500 500S800 830 1060 1040"
      />
      <circle className="rift__pit" cx="334" cy="302" r="58" />
      <circle className="rift__pit" cx="666" cy="698" r="58" />
      <path className="rift__lane" d="M90 860V170Q90 90 170 90H860" />
      <path className="rift__lane" d="M140 910H830Q910 910 910 830V140" />
      <path className="rift__lane" d="M150 850 850 150" />
      <path className="rift__base" d="M0 760A240 240 0 0 1 240 1000H28A28 28 0 0 1 0 972Z" />
      <path className="rift__base" d="M1000 240A240 240 0 0 1 760 0H972A28 28 0 0 1 1000 28Z" />

      {own.squares.map((wards, square) => {
        const { x, y } = at(square)
        const over = more.includes(square)
        const under = fewer.includes(square)
        const marked = over || under
        const strength = wards / highest
        const lit = difference ? over : strength > DARK
        const label = difference ? marked : labelled.includes(square) && wards > 0
        return (
          <g key={square} onPointerEnter={() => onPoint([square])} onPointerDown={() => onPoint([square])}>
            <rect className="rift__touch" x={x} y={y} width={SQUARE} height={SQUARE} />
            {lit && (
              <rect
                className="rift__light"
                x={x + 3}
                y={y + 3}
                width={SQUARE - 6}
                height={SQUARE - 6}
                rx="10"
                opacity={difference ? 0.9 : 0.95 * strength}
              />
            )}
            {difference && under && (
              <rect className="rift__under" x={x + 5} y={y + 5} width={SQUARE - 10} height={SQUARE - 10} rx="10" />
            )}
            {label && (
              <text
                className={`rift__value ${(difference ? over : strength > 0.45) ? 'rift__value--dark' : ''}`}
                x={x + SQUARE / 2}
                y={y + SQUARE / 2 + 12}
              >
                {text(square)}
              </text>
            )}
            {pointed.includes(square) && (
              <rect className="rift__pointed" x={x + 2} y={y + 2} width={SQUARE - 4} height={SQUARE - 4} rx="10" />
            )}
          </g>
        )
      })}

      <g className="rift__names">
        <text x="24" y="976">Own base</text>
        <text x="976" y="44" textAnchor="end">Enemy base</text>
        <text x="24" y="44">Top</text>
        <text x="976" y="976" textAnchor="end">Bottom</text>
        <text x="334" y="222" textAnchor="middle">Baron</text>
        <text x="666" y="800" textAnchor="middle">Dragon</text>
      </g>
    </svg>
  )
}
