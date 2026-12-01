import { afterEach, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { TowerChart } from './index.js'
import type { HorizontalBand, LayerView, Tower, VerticalBlock } from './index.js'

afterEach(cleanup)

const block = (overrides: Partial<VerticalBlock>): VerticalBlock => ({
  vBlockNo: 1, layerRef: 'L1', layerName: 'Working XL', layerType: 'XOL', contractRef: 'Maple XL',
  sharedRiskCount: 1, lowerLimit: 100, upperLimit: 300, layerAmount: 200, share: 100,
  normalizedShare: 100, participationShare: null, retainedShare: null, order: 100,
  cededShare: 100, currency: 'USD', accumulateBasis: 'CLM', protection: 'ALL', aad: 50,
  reinsurer: null, lineStatus: null, isRetention: false, color: '#ccc', colorKey: 'Working XL',
  colorOverride: null, label: 'Working XL', xSpan: [0, 1], ySpan: [0, 1], isPrimary: true,
  overlapId: null, ...overrides,
})

const band = (hyFrom: number, hyTo: number, ...verticalBlocks: VerticalBlock[]): HorizontalBand => ({
  bandRange: '', hBandNo: 1, hyFrom, hyTo, isUnlimited: false, verticalBlocks,
})

const report: LayerView = {
  contractRef: 'Maple XL', layerRef: 'L1', inuringStage: 3, input: 350,
  absorbedByAad: 50, paid: 100, blockedByLimit: 50, aboveLimit: 50, paidForRisk: 100,
  after: { limitLeft: 0, aadLeft: 0, reinstatementsUsed: 1 },
}

const tower: Tower = {
  towerNo: 1, towerName: 'Tower', unlimitedBands: [],
  bands: [
    band(0, 100, block({ layerName: 'Retention', contractRef: null, layerRef: null, isRetention: true })),
    band(100, 300, block({})),
    band(300, 400, block({ contractRef: 'Cedar XL', layerName: 'Upper XL', lowerLimit: 300, upperLimit: 400 })),
  ],
}

it('includes Our share in the recovery tooltip', () => {
  render(<TowerChart tower={tower} recovery={[{ ...report, ourShare: 25 }]} />)
  expect(screen.getByTitle(/^Working XL/).title).toContain('25 Our share.')
})

it('ends the recovery tooltip with the formatted Line amounts when supplied', () => {
  const { rerender } = render(<TowerChart tower={tower} recovery={[report]} />)
  const original = screen.getByTitle(/^Working XL/).title
  expect(original.endsWith('1 reinstatements used.')).toBe(true)

  rerender(<TowerChart tower={tower} recovery={[{ ...report, byLine: [] }]} />)
  expect(screen.getByTitle(/^Working XL/).title).toBe(original)

  rerender(<TowerChart tower={tower} recovery={[{ ...report, byLine: [
    { reinsurer: 'Maple Re', amount: 1200 }, { reinsurer: 'Pine Re', amount: 50 },
  ] }]} />)
  expect(screen.getByTitle(/^Working XL/).title).toBe(`${original}\nLines: Maple Re 1.2K, Pine Re 50.`)
})

it('stacks XOL parts at their amounts and matches a Layer within its Contract', () => {
  const { container } = render(<TowerChart tower={tower} recovery={[report]} loss={375} />)
  const working = screen.getByTitle(/^Working XL/)

  const label = '100 paid of 350 seen. 0 limit left, 1 reinstatements used.'
  expect(working.title).toContain(label)
  const [aad, paid, blocked] = screen.getAllByRole('img', { name: label })
  expect(working.contains(aad) && working.contains(paid) && working.contains(blocked)).toBe(true)
  expect(Number.parseFloat(aad.style.bottom)).toBeCloseTo(0)
  expect(Number.parseFloat(aad.style.height)).toBeCloseTo(25)
  expect(Number.parseFloat(paid.style.bottom)).toBeCloseTo(25)
  expect(Number.parseFloat(paid.style.height)).toBeCloseTo(50)
  expect(Number.parseFloat(blocked.style.bottom)).toBeCloseTo(75)
  expect(Number.parseFloat(blocked.style.height)).toBeCloseTo(25)
  expect(blocked.textContent).toBe('limit used up')
  expect(container.querySelector<HTMLElement>('.rt-recovery-input')?.style.bottom).toBe('100%')
  expect(screen.getByText('↑ 50 above').style.bottom).toBe('75%')
  expect(screen.getByLabelText('Inuring stage 3').textContent).toBe('3')
  expect(screen.getByText('Gross loss 375')).toBeTruthy()
  expect(screen.queryByRole('meter')).toBeNull()
})

it('shows the remaining annual limit next to the inuring-stage badge', () => {
  render(<TowerChart tower={tower} recovery={[{
    ...report, aggregateLimit: 1000, after: { ...report.after, limitLeft: 300 },
  }]} />)

  const label = '300 of 1K annual limit left'
  const gauge = screen.getByRole('meter', { name: label })
  expect(gauge.querySelector<HTMLElement>('.rt-gauge-fill')?.style.width).toBe('30%')
  expect(gauge.parentElement).toBe(screen.getByLabelText('Inuring stage 3').parentElement)
  const layerText = screen.getByText(/^Working XL, 200 xs/)
  expect(layerText.classList.contains('rt-caption-label')).toBe(true)
  expect(layerText.contains(gauge)).toBe(false)
  expect(screen.getByTitle(/^Working XL/).title).toContain(`100 paid of 350 seen. ${label}, 1 reinstatements used.`)
  expect(screen.getAllByRole('meter')).toHaveLength(1)
  expect(screen.queryByText('Exhausted')).toBeNull()
})

it('marks an exhausted Layer visually and in the accessible limit text', () => {
  render(<TowerChart tower={tower} recovery={[{
    ...report, aggregateLimit: 1000, after: { ...report.after, limitLeft: 1e-9 },
  }]} />)

  const gauge = screen.getByRole('meter', { name: 'Exhausted. 0 of 1K annual limit left' })
  const working = screen.getByTitle(/^Working XL/)
  expect(gauge.parentElement?.contains(screen.getByText('Exhausted'))).toBe(true)
  expect(working.classList.contains('rt-exhausted')).toBe(true)
  expect(working.title).toContain('\nExhausted. 100 paid of 350 seen. 0 of 1K annual limit left')
})

it('keeps the gauge and exhaustion status outside the truncating text in a shared caption row', () => {
  render(<TowerChart tower={tower} loss={305} recovery={[{ ...report, aggregateLimit: 1000 }]} />)

  const gauge = screen.getByRole('meter')
  const caption = gauge.closest('.rt-caption')
  const layerText = screen.getByText(/^Working XL, 200 xs/)
  const marker = screen.getByText('↑ 50 above')
  expect(caption?.nextElementSibling).toBe(marker)
  expect(caption?.parentElement?.classList.contains('rt-caption-row')).toBe(true)
  expect(layerText.parentElement).toBe(caption)
  expect(layerText.classList.contains('rt-caption-label')).toBe(true)
  expect(layerText.contains(gauge)).toBe(false)
  expect(layerText.contains(screen.getByLabelText('Inuring stage 3'))).toBe(false)
  expect(layerText.contains(screen.getByText('Exhausted'))).toBe(false)
})

it('omits the gauge without an aggregate limit or without recovery', () => {
  const { rerender } = render(<TowerChart tower={tower} recovery={[{
    ...report, aggregateLimit: null, after: { ...report.after, limitLeft: null },
  }]} />)
  expect(screen.queryByRole('meter')).toBeNull()

  rerender(<TowerChart tower={tower} />)
  expect(screen.queryByRole('meter')).toBeNull()
})

it.each([0, -100])('uses the plain limit text for an aggregate limit of %s', (aggregateLimit) => {
  render(<TowerChart tower={tower} recovery={[{ ...report, aggregateLimit }]} />)

  const working = screen.getByTitle(/^Working XL/)
  expect(working.title).toContain('100 paid of 350 seen. 0 limit left, 1 reinstatements used.')
  expect(working.classList.contains('rt-exhausted')).toBe(false)
  expect(screen.queryByRole('meter')).toBeNull()
})

it('draws the input of an unlimited proportional Layer across its share', () => {
  const proportional = block({
    contractRef: 'Maple XL', layerName: 'Quota share', layerType: 'QSR',
    lowerLimit: 0, upperLimit: null, xSpan: [0, 0.4],
  })
  const unlimitedTower: Tower = {
    ...tower,
    bands: [],
    unlimitedBands: [{
      ...band(0, 400, proportional), isUnlimited: true, hyTo: null,
    }],
  }

  const { rerender } = render(<TowerChart tower={unlimitedTower} loss={120} recovery={[{
    ...report, input: 120, paid: 48, paidForRisk: 48, absorbedByAad: 0, blockedByLimit: 0, aboveLimit: 0,
    after: { limitLeft: null, aadLeft: 0, reinstatementsUsed: 0 },
  }]} />)

  const overlay = screen.getByRole('img', { name: /^48 paid of 120 seen/ })
  expect(overlay.style.bottom).toBe('0%')
  expect(Number.parseFloat(overlay.style.height)).toBeGreaterThan(0)
  expect(screen.getByTitle(/^Quota share/).style.width).toBe('40%')
  expect(screen.getByText('Gross loss 120')).toBeTruthy()

  rerender(<TowerChart tower={unlimitedTower} recovery={[{ ...report, aggregateLimit: 1000 }]} />)
  expect(screen.queryByRole('meter')).toBeNull()
  expect(screen.getByTitle(/^Quota share/).classList.contains('rt-exhausted')).toBe(false)
})
