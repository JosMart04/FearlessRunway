import type { Count } from '../../data/scout.ts'
import { rateOf } from '../../engine/scout.ts'
import { percent } from '../../ui/format.ts'
import { STAGES } from './copy.ts'
import './StageChart.css'

interface Props {
  team: string
  counts: Count[]
  league: Count[]
}

const TOP = 1
const TICKS = [0.5, 0.75, 1]

/** Comfort picks as the series goes on, with the league as a dashed line behind. */
export function StageChart({ team, counts, league }: Props) {
  const rates = [counts, league].map((line) => line.map(rateOf)) as [number[], number[]]
  // The same scale for every team, unless one falls below it.
  const floor = Math.min(0.4, Math.floor(Math.min(...rates.flat()) * 10) / 10)
  const height = (rate: number) => (100 * (rate - floor)) / (TOP - floor)
  const across = (index: number) => (100 * (index + 0.5)) / STAGES.length
  const path = (line: number[]) =>
    line.map((rate, index) => `${index ? 'L' : 'M'}${across(index)} ${100 - height(rate)}`).join('')

  return (
    <figure className="chart">
      <figcaption className="visually-hidden">
        Share of comfort picks per game of the series. The table below has every number.
      </figcaption>
      <div className="chart__plot" aria-hidden="true">
        {TICKS.map((tick) => (
          <span key={tick} className="chart__tick" style={{ bottom: `${height(tick)}%` }}>
            {percent(tick)}
          </span>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path className="chart__league" d={path(rates[1])} />
          <path className="chart__team" d={path(rates[0])} />
        </svg>
        {STAGES.map((stage, index) => {
          const [own, other] = [rates[0][index]!, rates[1][index]!]
          const above = own >= other
          return (
            <span key={stage} className="chart__stage" style={{ left: `${across(index)}%` }}>
              <i className="chart__dot chart__dot--league" style={{ bottom: `${height(other)}%` }} />
              <i className="chart__dot" style={{ bottom: `${height(own)}%` }} />
              <b
                className={`chart__value ${above ? '' : 'chart__value--below'}`}
                style={{ bottom: `${height(own)}%` }}
              >
                {percent(own)}
              </b>
              <span
                className={`chart__value chart__value--league ${above ? 'chart__value--below' : ''}`}
                style={{ bottom: `${height(other)}%` }}
              >
                {index === 0 ? `League ${percent(other)}` : percent(other)}
              </span>
            </span>
          )
        })}
      </div>
      <p className="chart__legend" aria-hidden="true">
        <span className="chart__key">{team}</span>
        <span className="chart__key chart__key--league">League</span>
      </p>
    </figure>
  )
}
