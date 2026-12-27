import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { layerKey, layerViews, TowerChart } from './index.js'
import type { HorizontalBand, LayerView, RecoveryStory, StoryStep, Tower, VerticalBlock } from './index.js'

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

it('distinguishes contracts that reuse a layer reference', () => {
  const onSelect = vi.fn()
  const { rerender } = render(<TowerChart tower={tower} onSelect={onSelect} />)
  const [working, upper] = screen.getAllByRole('button')
  fireEvent.click(working)
  const key = layerKey({ contractRef: 'Maple XL', layerRef: 'L1' })
  expect(onSelect).toHaveBeenLastCalledWith(key)
  rerender(<TowerChart tower={tower} selectedKey={key} onSelect={onSelect} />)
  expect(working.classList.contains('is-selected')).toBe(true)
  expect(upper.classList.contains('is-dimmed')).toBe(true)
  fireEvent.click(upper)
  expect(onSelect).toHaveBeenLastCalledWith(layerKey({ contractRef: 'Cedar XL', layerRef: 'L1' }))
})

it('keeps the key out of an unnamed layer caption, title and accessible label', () => {
  const unnamed = block({ layerName: null, layerRef: null, layerType: null, blockKind: 'cedant', isRetention: true })
  render(<TowerChart tower={{ ...tower, bands: [band(100, 300, unnamed)] }} onSelect={() => {}} />)
  expect(screen.getByText('unknown')).toBeTruthy()
  const layer = screen.getByRole('button', { name: 'unknown, Retention' })
  expect(layer.title).not.toContain(layerKey(unnamed))
})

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

it.each([
  { gauge: 'with a gauge', aggregateLimit: 1000 },
  { gauge: 'without a gauge', aggregateLimit: null },
])('keeps two filled dots and one hollow dot visible in a narrow shared caption row $gauge', ({ aggregateLimit }) => {
  render(<div style={{ width: 200 }}><TowerChart tower={tower} loss={305} recovery={[{
    ...report, aggregateLimit, reinstatements: 3,
    after: { ...report.after, limitLeft: aggregateLimit === null ? null : 0, reinstatementsUsed: 2 },
  }]} /></div>)

  const dots = screen.getByRole('img', { name: '2 of 3 reinstatements used' })
  expect(dots.querySelectorAll('.rt-dot')).toHaveLength(3)
  expect([...dots.children].map((dot) => dot.classList.contains('rt-dot-filled'))).toEqual([true, true, false])
  const gauge = screen.queryByRole('meter')
  if (aggregateLimit === null) expect(gauge).toBeNull()
  else expect(gauge).toBeTruthy()
  expect(dots.previousElementSibling).toBe(gauge ?? screen.getByLabelText('Inuring stage 3'))
  expect(dots.parentElement?.classList.contains('rt-caption-status')).toBe(true)
  const caption = dots.closest('.rt-caption')
  expect(caption?.parentElement?.classList.contains('rt-caption-row')).toBe(true)
  expect(caption?.nextElementSibling).toBe(screen.getByText('↑ 50 above'))
  const layerText = screen.getByText(/^Working XL, 200 xs/)
  expect(layerText.classList.contains('rt-caption-label')).toBe(true)
  expect(layerText.contains(dots)).toBe(false)
  expect(screen.getByTitle(/^Working XL/).title).toContain('2 of 3 reinstatements used.')
})

it('empties a dot when a reduction releases a reinstatement', () => {
  const first: StoryStep = {
    step: 1, lossId: 'initial', claimId: 'claim', eventId: 'event', riskId: 'A', date: '2026-01-01',
    inuringStage: 1, contractRef: report.contractRef, layerRef: report.layerRef,
    basis: 'CLM', occurrenceKey: 'CLM:claim', input: { before: 0, after: 300 },
    belowAttachment: 100, absorbedByAad: 0, paid: 200, blockedByLimit: 0,
    aboveLimit: 0, notCovered: 0, outsideCession: 0, blockedBy: null,
    ceded: 200, retained: 0, reinstatementPremium: 0,
    before: { limitLeft: 600, aadLeft: 0, reinstatementsUsed: 0 },
    after: { limitLeft: 400, aadLeft: 0, reinstatementsUsed: 2 },
  }
  const reduction: StoryStep = {
    ...first, step: 2, lossId: 'reduction', date: '2026-01-02',
    input: { before: 300, after: 250 }, belowAttachment: 0, paid: -50, ceded: -50,
    before: first.after, after: { ...first.after, limitLeft: 450, reinstatementsUsed: 1 },
  }
  const story: RecoveryStory = {
    stages: [], events: [], steps: [first, reduction],
    layers: [{ contractRef: first.contractRef, layerRef: first.layerRef, aggregateLimit: null, reinstatements: 3 }],
  }
  const chart = (untilStep: number) =>
    <TowerChart tower={tower} recovery={layerViews(story, { riskId: 'A', untilStep })} />

  const { rerender } = render(chart(1))
  const initialDots = screen.getByRole('img', { name: '2 of 3 reinstatements used' })
  expect(initialDots.querySelectorAll('.rt-dot-filled')).toHaveLength(2)
  expect(initialDots.previousElementSibling).toBe(screen.getByLabelText('Inuring stage 1'))

  rerender(chart(2))
  const reducedDots = screen.getByRole('img', { name: '1 of 3 reinstatements used' })
  expect(reducedDots.querySelectorAll('.rt-dot')).toHaveLength(3)
  expect(reducedDots.querySelectorAll('.rt-dot-filled')).toHaveLength(1)
})

it('lowers the bucket fill when a reduction releases AAD at the selected Step', () => {
  const first: StoryStep = {
    step: 1, lossId: 'initial', claimId: 'claim', eventId: 'event', riskId: 'A', date: '2026-01-01',
    inuringStage: 1, contractRef: report.contractRef, layerRef: report.layerRef,
    basis: 'CLM', occurrenceKey: 'CLM:claim', input: { before: 0, after: 250 },
    belowAttachment: 100, absorbedByAad: 150, paid: 0, blockedByLimit: 0,
    aboveLimit: 0, notCovered: 0, outsideCession: 0, blockedBy: null,
    ceded: 0, retained: 0, reinstatementPremium: 0,
    before: { limitLeft: null, aadLeft: 150, reinstatementsUsed: 0 },
    after: { limitLeft: null, aadLeft: 0, reinstatementsUsed: 0 },
  }
  const reduction: StoryStep = {
    ...first, step: 2, lossId: 'reduction', date: '2026-01-02',
    input: { before: 250, after: 100 }, belowAttachment: 0, absorbedByAad: -150,
    before: first.after, after: { ...first.after, aadLeft: 150 },
  }
  const story: RecoveryStory = {
    stages: [], events: [], steps: [first, reduction],
    layers: [{ contractRef: first.contractRef, layerRef: first.layerRef, aggregateLimit: null, aad: 250 }],
  }
  const chart = (untilStep: number) =>
    <TowerChart tower={tower} recovery={layerViews(story, { riskId: 'A', untilStep })} />

  const { rerender } = render(chart(1))
  const full = screen.getByRole('meter', { name: 'AAD used up' })
  expect(full.getAttribute('aria-valuenow')).toBe('250')
  expect((full.firstElementChild as HTMLElement).style.height).toBe('100%')
  expect(screen.getByTitle(/^Working XL/).title).toContain('AAD used up.')

  rerender(chart(2))
  const reduced = screen.getByRole('meter', { name: '100 of 250 AAD absorbed' })
  expect((reduced.firstElementChild as HTMLElement).style.height).toBe('40%')
})

it('fills every dot when the reported usage exceeds the reinstatement count', () => {
  render(<TowerChart tower={tower} recovery={[{
    ...report, reinstatements: 2, after: { ...report.after, reinstatementsUsed: 3 },
  }]} />)

  const dots = screen.getByRole('img', { name: '3 of 2 reinstatements used' })
  expect(dots.querySelectorAll('.rt-dot-filled')).toHaveLength(2)
  expect(dots.children).toHaveLength(2)
})

it.each<{ name: string; recovery?: LayerView[] }>([
  { name: 'zero reinstatements', recovery: [{ ...report, reinstatements: 0 }] },
  { name: 'no reinstatement count', recovery: [report] },
  { name: 'an unmatched Layer', recovery: [{ ...report, contractRef: 'Other XL', reinstatements: 3 }] },
  { name: 'no recovery' },
])('omits the dots with $name', ({ recovery }) => {
  render(<TowerChart tower={tower} recovery={recovery} />)

  expect(screen.queryByRole('img', { name: /^\d+ of \d+ reinstatements used$/ })).toBeNull()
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

it('keeps the plain usage text for an XOL Layer without reinstatements', () => {
  render(<TowerChart tower={tower} recovery={[{
    ...report, reinstatements: 0, after: { ...report.after, reinstatementsUsed: 0 },
  }]} />)

  expect(screen.getByTitle(/^Working XL/).title).toContain('0 limit left, 0 reinstatements used.')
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
    reinstatements: 0,
    after: { limitLeft: null, aadLeft: 0, reinstatementsUsed: 0 },
  }]} />)

  const overlay = screen.getByRole('img', { name: /^48 paid of 120 seen/ })
  expect(overlay.style.bottom).toBe('0%')
  expect(Number.parseFloat(overlay.style.height)).toBeGreaterThan(0)
  expect(screen.getByTitle(/^Quota share/).style.width).toBe('40%')
  expect(screen.getByTitle(/^Quota share/).title).toContain('No aggregate limit, 0 reinstatements used.')
  expect(screen.getByText('Gross loss 120')).toBeTruthy()

  rerender(<TowerChart tower={unlimitedTower} recovery={[{ ...report, aggregateLimit: 1000, aad: 250, reinstatements: 3 }]} />)
  expect(screen.queryByRole('meter')).toBeNull()
  expect(screen.queryByRole('img', { name: '1 of 3 reinstatements used' })).toBeNull()
  expect(screen.getByTitle(/^Quota share/).classList.contains('rt-exhausted')).toBe(false)
})

it.each([['alone', false], ['with the gauge and dots', true]])('keeps the AAD bucket in a narrow shared row %s', (_, withCover) => {
  render(<div style={{ width: 200 }}><TowerChart tower={tower} loss={305} recovery={[{
    ...report, aad: 250, aggregateLimit: withCover ? 1000 : null,
    reinstatements: withCover ? 3 : 0,
    after: { ...report.after, aadLeft: 150 },
  }]} /></div>)

  const bucket = screen.getByRole('meter', { name: '100 of 250 AAD absorbed' })
  expect(bucket.getAttribute('aria-valuemin')).toBe('0')
  expect(bucket.getAttribute('aria-valuemax')).toBe('250')
  expect(bucket.getAttribute('aria-valuenow')).toBe('100')
  expect((bucket.firstElementChild as HTMLElement).style.height).toBe('40%')
  expect(bucket.previousElementSibling).toBe(withCover
    ? screen.getByRole('img', { name: '1 of 3 reinstatements used' })
    : screen.getByLabelText('Inuring stage 3'))
  expect(bucket.closest('.rt-caption-row')?.contains(screen.getByText('↑ 50 above'))).toBe(true)
  expect(screen.getByTitle(/^Working XL/).title).toContain('100 of 250 AAD absorbed.')
})

it('preserves markup with zero AAD, and omits the bucket with unmatched or absent recovery', () => {
  const { container, rerender } = render(<TowerChart tower={tower} recovery={[report]} />)
  const withoutAad = container.innerHTML
  rerender(<TowerChart tower={tower} recovery={[{ ...report, aad: 0 }]} />)
  expect(container.innerHTML).toBe(withoutAad)

  rerender(<TowerChart tower={tower} />)
  expect(screen.queryByRole('meter')).toBeNull()
  const withoutRecovery = container.innerHTML
  rerender(<TowerChart tower={tower} recovery={[{ ...report, contractRef: 'Unmatched', aad: 250 }]} />)
  expect(container.innerHTML).toBe(withoutRecovery)
})

const narrow: Tower = {
  ...tower,
  bands: [band(0, 100, block({ reinsurer: 'Amber Re', share: 25 }))],
}

function stubMeasurement(letterWidth = () => 6) {
  let width = 17
  let resize: () => void
  const disconnect = vi.fn()
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resize = callback }
    observe() {}
    disconnect = disconnect
  })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return new DOMRect(0, 0, this.classList.contains('rt-ruler') ? width : this.textContent!.length * letterWidth(), 0)
  })
  return {
    disconnect,
    resize(next: number) {
      width = next
      act(() => resize())
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('fits each caption to its own Layer when Contracts reuse a reference', () => {
  const observer = stubMeasurement()
  const lines = [
    block({ contractRef: 'A', layerName: 'Alpha', reinsurer: 'Bay Re', xSpan: [0, 0.5] }),
    block({ contractRef: 'B', layerName: 'Beta', reinsurer: 'Pine Re', xSpan: [0.5, 1] }),
  ]
  const { container } = render(<TowerChart tower={{ ...tower, bands: [band(100, 300, ...lines)] }} />)
  observer.resize(160)
  expect(Array.from(container.querySelectorAll('.rt-caption .rt-heading'), node => node.textContent))
    .toEqual(['Alpha', 'Beta'])
})

it('draws a Layer that has no width', () => {
  const observer = stubMeasurement()
  const line = block({ contractRef: 'A', layerName: 'Alpha', reinsurer: 'Bay Re', xSpan: [0.5, 0.5] })
  render(<TowerChart tower={{ ...tower, bands: [band(100, 300, line)] }} />)
  expect(() => observer.resize(160)).not.toThrow()
})

it('keeps the original lines and caption without measurement', () => {
  const { container } = render(<TowerChart tower={narrow} />)
  expect(screen.getByText('Amber Re').nextElementSibling?.textContent).toBe('25%')
  expect(container.querySelector('.rt-caption')?.textContent).toBe('Working XL, 200 xs 100 xs 50 per claim')
  expect(container.querySelector('.rt-sideways')).toBeNull()
})

it('refits in both directions without changing the button name', () => {
  const observer = stubMeasurement()
  const { unmount } = render(<TowerChart tower={narrow} onSelect={() => {}} />)
  const button = () => screen.getByRole('button', { name: /Amber Re\s*25%/ })
  expect(button().querySelector('.rt-sideways')?.textContent).toBe('Amber Re 25%')
  expect(button().title).toContain('200 xs 100 xs 50 per claim')
  observer.resize(400)
  expect(button().querySelector('.rt-sideways')).toBeNull()
  expect(button().title).toBe('Working XL\nAmber Re\n25%')
  observer.resize(10)
  expect(button().textContent).toBe('')
  observer.resize(17)
  expect(button().querySelector('.rt-sideways')).toBeTruthy()
  unmount()
  expect(observer.disconnect).toHaveBeenCalled()
})

it('keeps missing text available on a plain block without labelling a generic div', () => {
  const observer = stubMeasurement()
  const { container } = render(<TowerChart tower={narrow} />)
  observer.resize(10)
  const shape = container.querySelector('.rt-shape')!
  expect(shape.hasAttribute('aria-label')).toBe(false)
  expect(shape.querySelector('.rt-sr-only')?.textContent).toBe('Amber Re 25%')
})

it('remeasures after a font loads at the same plot width and removes the listener', () => {
  const fonts = new EventTarget()
  const remove = vi.spyOn(fonts, 'removeEventListener')
  const original = Object.getOwnPropertyDescriptor(document, 'fonts')
  Object.defineProperty(document, 'fonts', { configurable: true, value: fonts })
  try {
    let letterWidth = 6
    const observer = stubMeasurement(() => letterWidth)
    const { container, unmount } = render(<TowerChart tower={narrow} />)
    observer.resize(56)
    expect(container.querySelector('.rt-sideways')).toBeNull()
    letterWidth = 10
    act(() => { fonts.dispatchEvent(new Event('loadingdone')) })
    expect(container.querySelector('.rt-sideways')).toBeTruthy()
    unmount()
    expect(remove).toHaveBeenCalledWith('loadingdone', expect.any(Function))
  } finally {
    if (original) Object.defineProperty(document, 'fonts', original)
    else Reflect.deleteProperty(document, 'fonts')
  }
})

it('leaves out the caption box when none of the name fits, but keeps its text', () => {
  const observer = stubMeasurement()
  const { container } = render(<TowerChart tower={narrow} />)
  observer.resize(17)
  expect(container.querySelector('.rt-caption')).toBeNull()
  expect(screen.getByText('Working XL, 200 xs 100 xs 50 per claim').className).toBe('rt-sr-only')
})

it('aligns grid lines with finite ticks and ends the open fade before the name', () => {
  const observer = stubMeasurement()
  const open: Tower = {
    ...tower,
    unlimitedBands: [{
      ...band(400, 500, block({ layerRef: 'Sky', layerName: 'Sky', reinsurer: 'Cloud Re', upperLimit: null })),
      hyTo: null, isUnlimited: true,
    }],
  }
  const { container } = render(<TowerChart tower={open} height={300} selectedKey={layerKey({ contractRef: 'Maple XL', layerRef: 'Sky' })} />)
  observer.resize(400)
  const bottoms = (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)].map(el => el.style.bottom)
  expect(bottoms('.rt-gridline')).toEqual(bottoms('.rt-tick:not(.rt-tick-open)'))
  expect(screen.getByText('no limit')).toBeTruthy()
  const shape = screen.getByText('Cloud Re').closest<HTMLElement>('.is-open-top.is-selected')!
  expect(shape.style.getPropertyValue('--_rt-fade')).toBe('13px')
})

it('keeps the accessible recovery summary when a label needs the blocked area', () => {
  const observer = stubMeasurement()
  const { container } = render(<TowerChart tower={tower} recovery={[{
    ...report, paid: 50, blockedByLimit: 100, aggregateLimit: 300,
  }]} />)
  observer.resize(400)
  const blocked = container.querySelector('.rt-recovery-blocked')!
  expect(blocked.textContent).toBe('')
  expect(blocked.getAttribute('aria-label')).toContain('Exhausted. 50 paid of 350 seen.')
})

it('marks only proportional recovery shading to fade at an open top', () => {
  const share = block({ contractRef: 'Birch QS', layerRef: 'Q1', layerName: 'Quota share', layerType: 'QSR', upperLimit: null })
  const open: Tower = { ...tower, unlimitedBands: [{ ...band(400, 500, share), hyTo: null, isUnlimited: true }] }
  render(<TowerChart tower={open} recovery={[report, { ...report, contractRef: 'Birch QS', layerRef: 'Q1' }]} />)
  const overlay = (name: RegExp) => screen.getByTitle(name).querySelector('.rt-recovery-overlay')!.className
  expect(overlay(/^Quota share/)).toContain('rt-recovery-proportional')
  expect(overlay(/^Working XL/)).not.toContain('rt-recovery-proportional')
})

const strip = block({ layerName: 'Oak', layerType: 'FAC', participationShare: 60, cededShare: 30, order: 50 })
const strips = (...blocks: VerticalBlock[]) => ({ ...tower, bands: [band(0, 100, ...blocks)] })

it.each([false, true])('fits the risk caption and preserves its full button name and title (recovery %s)', recovery => {
  const observer = stubMeasurement()
  const line = { ...strip, reinsurer: 'Elm Re' }
  const { container } = render(<TowerChart tower={strips(line)} onSelect={vi.fn()}
    recovery={recovery ? [{ ...report, aboveLimit: 0 }] : undefined} />)
  const badge = recovery ? 18 : 0
  for (const [width, expected] of [[200, 'Oak, 30% of the risk'], [52, 'FAC 30%'], [28, '30%']] as const) {
    observer.resize(width + badge)
    const caption = container.querySelector('.rt-caption')!
    expect(caption.querySelector('.rt-heading')?.textContent ?? caption.lastChild?.textContent).toBe(expected)
    if (recovery) expect(screen.getByLabelText('Inuring stage 3')).toBeTruthy()
  }
  for (const width of [42, 10]) {
    observer.resize(width)
    const button = screen.getByRole('button', { name: /^Oak, 30% of the risk Elm Re 100%/ })
    expect(button.title.match(/30% of the risk/g)).toHaveLength(1)
    if (recovery) expect(screen.getByLabelText('Inuring stage 3')).toBeTruthy()
  }
})

it.each(['FAC', 'QSR'])('fits unnamed %s blocks and moves the share into a recovery caption', layerType => {
  const observer = stubMeasurement()
  const data = strips({ ...strip, layerType })
  const { container, rerender } = render(<TowerChart tower={data} height={39} onSelect={vi.fn()} />)
  const button = () => screen.getByRole('button', { name: /Oak \(L1\).*30% of the risk/ })
  observer.resize(160)
  expect(button().firstElementChild?.textContent).toBe('Oak (L1)')
  expect(button().lastElementChild?.textContent).toBe('30% of the risk')
  observer.resize(50)
  expect(button().textContent).toBe(layerType === 'FAC' ? 'FAC 30%' : 'QS 30%')
  observer.resize(26)
  expect(button().textContent).toBe('30%')
  expect(button().title).toContain('30% of the risk')
  rerender(<TowerChart tower={data} recovery={[{ ...report, aboveLimit: 0 }]} onSelect={vi.fn()} />)
  observer.resize(200)
  expect(container.querySelector('.rt-caption')?.textContent).toContain('Oak, 30% of the risk')
  expect(button().textContent).toBe('Oak (L1)')
  expect(button().title.match(/30% of the risk/g)).toHaveLength(1)
})

it('keeps the full risk label on a static block with a hidden caption', () => {
  const observer = stubMeasurement()
  const { container } = render(<TowerChart tower={strips({ ...strip, reinsurer: 'Elm Re' })} />)
  observer.resize(10)
  const shape = container.querySelector<HTMLElement>('.rt-shape')!
  expect(shape.title).toContain('Oak, 30% of the risk')
  expect(shape.querySelector('.rt-sr-only')?.textContent).toBe('Oak, 30% of the risk Elm Re 100%')
})

it('keeps the old block lines even if the surplus block is not primary', () => {
  const data = strips(strip, block({ layerType: 'SPL', isPrimary: false }))
  render(<TowerChart tower={data} />)
  expect(screen.getByText('60%')).toBeTruthy()
  expect(screen.getByText('Placed at 30%')).toBeTruthy()
})

it.each([false, true])('turns the percentage when even the bare figure is too wide (recovery %s)', recovery => {
  const observer = stubMeasurement()
  const data = strips({ ...strip, layerType: 'QSR', reinsurer: 'Elm Re' })
  const { container } = render(<TowerChart tower={data} recovery={recovery ? [report] : undefined} />)
  observer.resize(18)
  expect(container.querySelector('.rt-caption-sideways .rt-heading')?.textContent).toBe('30%')
  if (recovery) expect(screen.getByLabelText('Inuring stage 3')).toBeTruthy()
  observer.resize(46 + (recovery ? 18 : 0))
  expect(container.querySelector('.rt-caption .rt-heading')?.textContent).toBe('QS 30%')
  expect(container.querySelector('.rt-caption-sideways')).toBeNull()
})

it('keeps each strip’s share when a shared recovery caption is ambiguous', () => {
  const observer = stubMeasurement()
  const fac = block({ ...strip, layerRef: '', xSpan: [0, 0.3] })
  const qs = block({ ...fac, layerType: 'QSR', cededShare: 20, xSpan: [0.3, 0.5] })
  const { container } = render(<TowerChart tower={strips(fac, qs)} onSelect={vi.fn()}
    recovery={[{ ...report, layerRef: '', aboveLimit: 0 }]} />)
  observer.resize(240)
  const [first, second] = screen.getAllByRole('button')
  expect(second.title).toContain('20% of the risk')
  expect(first.title).toContain('30% of the risk')
  expect(container.querySelectorAll('.rt-caption')).toHaveLength(1)
  expect(container.querySelector('.rt-caption')?.textContent).toBe('3Oak')
  expect(first.textContent).toBe('FAC 30%')
  expect(second.textContent).toBe('QS 20%')
  observer.resize(600)
  expect(first.textContent).toContain('30% of the risk')
  expect(second.textContent).toContain('20% of the risk')
})

it('puts the share back in a 45px square block when only the badge fits above it', () => {
  const observer = stubMeasurement()
  const data = strips({ ...strip, layerRef: '', cededShare: 20 })
  const { container } = render(<TowerChart tower={data} height={45} onSelect={vi.fn()}
    recovery={[{ ...report, layerRef: '', aboveLimit: 0 }]} />)
  const button = screen.getByRole('button')
  for (const width of [45, 46, 45]) {
    observer.resize(width)
    expect(screen.getByLabelText('Inuring stage 3')).toBeTruthy()
    expect(container.querySelector('.rt-heading')?.textContent).toBe(width === 45 ? '' : '20%')
    expect(button.textContent).toBe(width === 45 ? '20%' : 'Oak')
  }
})
