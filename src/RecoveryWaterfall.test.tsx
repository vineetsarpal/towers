import { afterEach, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { RecoveryWaterfall } from './index.js'

afterEach(cleanup)

it('draws Gross, a bar per stage in order, and Net retained last', () => {
  render(<RecoveryWaterfall
    event={{
      key: 'hail', gross: 2500,
      stages: [{ inuringStage: 1, ceded: 1000 }, { inuringStage: 2, ceded: 250 }, { inuringStage: 3, ceded: 0 }],
      netRetained: 1250,
    }}
    stages={[
      { inuringStage: 2, rank: 20, label: 'Per-event XL' },
      { inuringStage: 1, rank: 10, label: 'Proportional' },
      { inuringStage: 3, rank: 30, label: 'Aggregate XL' },
    ]}
    currency="USD"
    height={200}
  />)

  const list = screen.getByRole('list', { name: 'Recovery waterfall' })
  const rows = within(list).getAllByRole('listitem')
  expect(rows.map((row) => row.textContent)).toEqual([
    'Gross2.5K USD',
    'Proportional-1K USD',
    'Per-event XL-250 USD',
    'Aggregate XL0 USD',
    'Net retained1.3K USD',
  ])
  expect(list.style.height).toBe('200px')
  const bars = list.querySelectorAll<HTMLElement>('.rt-waterfall-bar')
  expect(Array.from(bars, (bar) => [bar.style.left, bar.style.width])).toEqual([
    ['0%', '100%'], ['60%', '40%'], ['50%', '10%'], ['50%', '0%'], ['0%', '50%'],
  ])
})

it('formats ceded amounts directly even when the bar is too small to draw', () => {
  render(<RecoveryWaterfall
    event={{ key: 'hail', gross: 1e16, stages: [{ inuringStage: 1, ceded: 0.25 }], netRetained: 1e16 }}
    stages={[{ inuringStage: 1, rank: 10, label: 'Proportional' }]}
  />)

  expect(screen.getByText('-0.25')).toBeTruthy()
})

it('draws only Our share stage bars for a reinsurer', () => {
  render(<RecoveryWaterfall
    event={{
      key: 'hail', gross: 2500, netRetained: null,
      stages: [
        { inuringStage: 1, ceded: null, ourShare: 100 },
        { inuringStage: 2, ceded: null, ourShare: -25 },
        { inuringStage: 3, ceded: null, ourShare: 0 },
      ],
    }}
    stages={[
      { inuringStage: 1, rank: 10, label: 'Proportional' },
      { inuringStage: 2, rank: 20, label: 'Per-event XL' },
      { inuringStage: 3, rank: 30, label: 'Aggregate XL' },
    ]}
    currency="USD"
  />)

  const list = screen.getByRole('list', { name: 'Our share by stage' })
  expect(within(list).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
    'Proportional100 USD',
    'Per-event XL-25 USD',
    'Aggregate XL0 USD',
  ])
  const bars = list.querySelectorAll<HTMLElement>('.rt-waterfall-bar')
  expect(Array.from(bars, (bar) => [bar.style.left, bar.style.width])).toEqual([
    ['0%', '100%'], ['75%', '25%'], ['75%', '0%'],
  ])
})
