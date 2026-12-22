import { themeAttributes } from './theme.js'
import type { ThemeProps } from './theme.js'
import { formatAmount } from './tower.js'
import type { StoryEvent, StoryStage } from './types.js'

export type RecoveryWaterfallProps = ThemeProps & {
  event: StoryEvent
  stages: StoryStage[]
  currency?: string
  /** Plot height in pixels. Defaults to the space needed by the rows. */
  height?: number
}

export default function RecoveryWaterfall({ event, stages, currency, height, theme, mode }: RecoveryWaterfallProps) {
  const labels = new Map(stages.map(({ inuringStage, label }) => [inuringStage, label]))
  const { netRetained } = event
  const isReinsurer = netRetained === null
  let balance = isReinsurer ? 0 : event.gross
  const stageBars = event.stages.map(({ inuringStage, ceded, ourShare }) => {
    const amount = isReinsurer ? (ourShare ?? 0) : -(ceded ?? 0)
    const from = balance
    balance += amount
    return { key: inuringStage, label: labels.get(inuringStage) ?? `Stage ${inuringStage}`, from, to: balance, amount }
  })
  const bars = isReinsurer ? stageBars : [
    { key: 'gross', label: 'Gross', from: 0, to: event.gross, amount: event.gross },
    ...stageBars,
    { key: 'retained', label: 'Net retained', from: 0, to: netRetained, amount: netRetained },
  ]
  const endpoints = bars.flatMap(({ from, to }) => [from, to])
  const min = Math.min(0, ...endpoints)
  const span = Math.max(0, ...endpoints) - min
  const percent = (amount: number) => span === 0 ? 0 : amount / span * 100

  return (
    <ol {...themeAttributes({ theme, mode })} className="rt-waterfall" style={{ height }} role="list" aria-label={isReinsurer ? 'Our share by stage' : 'Recovery waterfall'}>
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
