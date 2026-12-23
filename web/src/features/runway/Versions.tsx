import { useEffect, useMemo, useRef, useState } from 'react'
import type { Planner } from '../../data/planner.ts'
import { brokenOf, comparePlans, completenessOf, type ComparedCell } from '../../engine/compare.ts'
import type { Lineups } from '../../engine/types.ts'
import { Sideways } from '../../ui/Sideways.tsx'
import { brokenCopy, placedCopy, sourceCopy, unevenCopy } from './compare-copy.ts'
import { LEVEL_NAMES, number, plural, ROLE_NAMES } from './copy.ts'
import { versionOf, versionsOf, type Plan, type Version } from './plan.ts'
import { allRunways } from './wave.ts'
import './Versions.css'

const NAMES: Record<Version, string> = { a: 'Plan A', b: 'Plan B' }

/** Which of the two plans is open. The second one starts as a copy, so nothing is lost by trying. */
export function VersionChoice({ plan, onOpen }: { plan: Plan; onOpen: (version: Version) => void }) {
  const open = versionOf(plan)
  return (
    <div className="versions" role="group" aria-label="Plans of this series">
      {(['a', 'b'] as const).map((version) => {
        const isNew = version === 'b' && !plan.twin
        return (
          <button
            key={version}
            type="button"
            className="chip"
            aria-pressed={version === open}
            title={isNew ? 'Starts as a copy of Plan A' : undefined}
            onClick={() => onOpen(version)}
          >
            {isNew ? `+ ${NAMES[version]}` : NAMES[version]}
          </button>
        )
      })}
    </div>
  )
}

interface CompareProps {
  plan: Plan
  lineups: Lineups
  planner: Planner
  /** Leaves only the plan that is open. */
  onDrop: () => void
}

/** Opens both plans side by side: what each role can choose from in every game. */
export function CompareButton(props: CompareProps) {
  const [open, setOpen] = useState(false)
  if (!props.plan.twin) return null
  return (
    <>
      <button type="button" className="button button--small" onClick={() => setOpen(true)}>
        Compare
      </button>
      {open && <Compare {...props} onClose={() => setOpen(false)} />}
    </>
  )
}

const alertsCopy = ({ low, critical }: Record<'low' | 'critical', number>) =>
  low + critical === 0 ? 'none' : `${number(low)} low and ${number(critical)} critical`

function Compare({ plan, lineups, planner, onDrop, onClose }: CompareProps & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (dialog.current!.open) return
    dialog.current!.showModal()
    // The browser chooses the first button and goes down to it, WebKit a moment later: what is said before the
    // numbers would be out of view.
    title.current!.focus({ preventScroll: true })
    dialog.current!.scrollTop = 0
  }, [])
  const { a, b } = versionsOf(plan)
  const { runways, different, total, alerts } = useMemo(
    () => comparePlans(allRunways(a!, lineups), allRunways(b!, lineups)),
    [a, b, lineups],
  )
  const completeness = useMemo(() => completenessOf(a!, b!), [a, b])
  const uneven = unevenCopy(completeness)
  const broken = useMemo(() => brokenOf(a!, b!), [a, b])
  const championName = (id: string) =>
    planner.champions.find((champion) => champion.id === id)?.name ?? 'an unknown champion'
  const open = versionOf(plan)
  return (
    <dialog ref={dialog} className="confirm compare" aria-labelledby="compare-title" onClose={onClose}>
      <h2 ref={title} id="compare-title" tabIndex={-1}>
        {different === 0
          ? 'Both plans leave the same options.'
          : `${number(different)} of ${number(total)} numbers ${different === 1 ? 'changes' : 'change'} from one plan to the other.`}
      </h2>
      {uneven && (
        <p className="compare__uneven" role="note">
          <strong>{uneven.title}</strong> {uneven.detail}
        </p>
      )}
      {broken.length > 0 && (
        <div className="compare__broken" role="note">
          <strong>Not everything that is planned can be played.</strong>
          <ul>
            {broken.map((one) => (
              <li key={`${one.plan}${one.game}${one.championId}`}>{brokenCopy(one, championName)}</li>
            ))}
          </ul>
        </div>
      )}
      <p>
        <strong>{placedCopy(completeness)}</strong> The numbers are the comfort picks each role can choose from, game by game. Alerts: Plan A, {alertsCopy(alerts.a)}; Plan B,{' '}
        {alertsCopy(alerts.b)}. A thin line around a number is low, 3 or 4; a thick one is critical, 0 to 2.
        They count options, and do not say which plan is better.
      </p>
      <Sideways className="compare__scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Runway</span>
              </th>
              {a!.games.map((_, game) => (
                <th key={game} scope="col">
                  <span className="compare__word">Game </span>
                  {game + 1}
                </th>
              ))}
              <th scope="col">League median</th>
            </tr>
          </thead>
          {(['us', 'them'] as const).map((side) => (
            <tbody key={side} className={`compare__team compare__team--${side}`}>
              <tr>
                <th scope="rowgroup" className="compare__name">
                  {lineups[side].name}
                </th>
                <td colSpan={a!.games.length + 1}>
                  <span className="visually-hidden">Options in each game</span>
                </td>
              </tr>
              {runways
                .filter((one) => one.side === side)
                .map(({ starter, games }) => {
                  const { medianLights, players } = planner.baselines[starter.role]
                  return (
                    <tr key={starter.role}>
                      <th scope="row">
                        <strong>{ROLE_NAMES[starter.role]}</strong> {starter.player ?? 'Open spot'}
                        <small> {sourceCopy(starter)}</small>
                      </th>
                      {games.map((cell, game) => (
                        <td key={game}>
                          {starter.lights.length === 0 ? '–' : <Cell {...cell} />}
                        </td>
                      ))}
                      <td className="compare__league">
                        {medianLights ?? '–'} <small>({plural(players, 'player')})</small>
                      </td>
                    </tr>
                  )
                })}
            </tbody>
          ))}
        </table>
      </Sideways>
      <div className="confirm__actions">
        <button type="button" className="button button--main" onClick={() => dialog.current!.close()}>
          Close
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            dialog.current!.close()
            onDrop()
          }}
        >
          Keep only {NAMES[open]}
        </button>
      </div>
    </dialog>
  )
}

/** One number when both plans agree, and the two of them, each with its letter, when they do not. */
function Cell({ a, b, levels, different }: ComparedCell) {
  const one = (version: Version, value: number) => (
    <span className={`compare__value compare__value--${levels[version]}`}>
      {different && <i>{version.toUpperCase()}</i>}
      {number(value)}
      {LEVEL_NAMES[levels[version]] && <span className="visually-hidden"> {LEVEL_NAMES[levels[version]]}</span>}
    </span>
  )
  return different ? (
    <span className="compare__both">
      {one('a', a)}
      {one('b', b)}
    </span>
  ) : (
    one('a', a)
  )
}
