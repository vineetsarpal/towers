import { formatAmount } from './tower.js'
import type { StoryEvent, StoryStage } from './types.js'

export type RecoveryWaterfallProps = {
  event: StoryEvent
  stages: StoryStage[]
  currency?: string
  /** Plot height in pixels. Defaults to the space needed by the rows. */
  height?: number
}

export default function RecoveryWaterfall({ event, stages, currency, height }: RecoveryWaterfallProps) {
  const labels = new Map(stages.map(({ inuringStage, label }) => [inuringStage, label]))
  let balance = event.gross
  const bars = [
    { key: 'gross', label: 'Gross', from: 0, to: event.gross, amount: event.gross },
    ...event.stages.map(({ inuringStage, ceded }) => {
      const from = balance
      balance -= ceded
      return { key: inuringStage, label: labels.get(inuringStage) ?? `Stage ${inuringStage}`, from, to: balance, amount: -ceded }
    }),
    { key: 'retained', label: 'Net retained', from: 0, to: event.netRetained, amount: event.netRetained },
  ]
  const endpoints = bars.flatMap(({ from, to }) => [from, to])
  const min = Math.min(...endpoints)
  const span = Math.max(...endpoints) - min
  const percent = (amount: number) => span === 0 ? 0 : amount / span * 100

  return (
    <ol className="rt-waterfall" style={{ height }} role="list" aria-label="Recovery waterfall">
      {bars.map(({ key, label, from, to, amount }) => (
        <li key={key} className={typeof key === 'number' ? 'rt-waterfall-stage' : 'rt-waterfall-total'}>
          <span>{label}</span>
          <span className="rt-waterfall-track" aria-hidden>
            <span
              className="rt-waterfall-bar"
              style={{ left: `${percent(Math.min(from, to) - min)}%`, width: `${percent(Math.abs(to - from))}%` }}
            />
          </span>
          <span className="rt-waterfall-amount">
            {formatAmount(amount)}{currency ? ` ${currency}` : ''}
          </span>
        </li>
      ))}
    </ol>
  )
}
