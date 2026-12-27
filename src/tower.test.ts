import { describe, expect, it } from 'vitest'
import type { LayerView, Tower, VerticalBlock } from './types.js'
import { blockLines, formatAmount, isLayerCedant, layerCaptions, layerKey, towerShapes } from './tower.js'

const block = (over: Partial<VerticalBlock>): VerticalBlock => ({
  vBlockNo: 0, sharedRiskCount: 1, color: '#ccc', layerRef: null, layerName: 'L', layerType: 'XOL', contractRef: null, lowerLimit: 0,
  upperLimit: 100, layerAmount: 100, share: 100, normalizedShare: 100, participationShare: null,
  retainedShare: null, order: 100, cededShare: 100, currency: 'USD', accumulateBasis: 'CLM',
  protection: 'ALL', aad: null, reinsurer: null, lineStatus: null, isRetention: false,
  colorKey: 'L', colorOverride: null, label: 'L', xSpan: [0, 1], ySpan: [0, 1], isPrimary: true,
  overlapId: null, ...over,
})
const retention = (xSpan: [number, number]) =>
  block({ layerName: 'Retention', layerType: null, isRetention: true, colorKey: 'retention', xSpan })
const band = (hyFrom: number, hyTo: number, verticalBlocks: VerticalBlock[]) => ({
  bandRange: '', hBandNo: 0, hyFrom, hyTo, isUnlimited: false, verticalBlocks,
})

// Story example 3: quota share (20% retained) under per-claim XOL placed 60/40, then a full layer.
const qs = block({ layerName: 'Cont-QS1', layerRef: 'QS', layerType: 'QSR', participationShare: 100, retainedShare: 20, cededShare: 80, xSpan: [0, 0.8] })
const ly1 = block({ layerName: 'Xol-Ly1', layerRef: 'L1', lowerLimit: 250, upperLimit: 400, layerAmount: 150, order: 60, cededShare: 60, xSpan: [0, 0.6] })
const ly2 = block({ layerName: 'Xol-Ly2', layerRef: 'L2', lowerLimit: 250, upperLimit: 400, layerAmount: 150, order: 40, cededShare: 40, xSpan: [0.6, 1] })
const ly3 = block({ layerName: 'Xol-Ly3', layerRef: 'L3', lowerLimit: 400, upperLimit: 500, layerAmount: 100, xSpan: [0, 1] })
const example3: Tower = {
  towerNo: 1, towerName: 'Tower', unlimitedBands: [],
  bands: [
    band(0, 100, [qs, retention([0.8, 1])]),
    band(100, 250, [qs, retention([0.8, 1])]),
    band(250, 400, [ly1, ly2]),
    band(400, 500, [ly3]),
  ],
}

describe('isLayerCedant', () => {
  it('uses the contract reference even when the Layer reference is absent', () => {
    expect(isLayerCedant(block({ blockKind: 'cedant', contractRef: 'C1', isRetention: true }))).toBe(true)
    expect(isLayerCedant({ ...retention([0, 1]), blockKind: 'cedant' })).toBe(false)
    expect(isLayerCedant(block({ contractRef: 'C1', isRetention: true }))).toBe(false)
  })
})

describe('towerShapes', () => {
  it('joins a layer cut across bands into one rectangle', () => {
    const shapes = towerShapes(example3)

    expect(shapes.map((s) => [s.block.layerName, s.from, s.to, s.x0, s.x1])).toEqual([
      ['Cont-QS1', 0, 250, 0, 0.8],
      ['Retention', 0, 250, 0.8, 1],
      ['Xol-Ly1', 250, 400, 0, 0.6],
      ['Xol-Ly2', 250, 400, 0.6, 1],
      ['Xol-Ly3', 400, 500, 0, 1],
    ])
  })

  it('runs an unlimited layer the full height, marked as having no top', () => {
    const tower: Tower = {
      towerNo: 1, towerName: 'Tower', bands: [],
      unlimitedBands: [{ bandRange: '', hBandNo: 1, hyFrom: 0, hyTo: null, isUnlimited: true, verticalBlocks: [qs, retention([0.8, 1])] }],
    }

    expect(towerShapes(tower).map((s) => [s.block.layerName, s.from, s.to])).toEqual([
      ['Cont-QS1', 0, null],
      ['Retention', 0, null],
    ])
  })

  it('joins cedant pieces only within the same Layer', () => {
    const filler = { ...retention([0, 1]), blockKind: 'cedant' as const }
    const cedant = { ...filler, contractRef: 'C1', layerRef: 'L1', layerName: 'Working XL' }
    const upper = { ...cedant, layerRef: 'L2', layerName: 'Upper XL' }
    const tower: Tower = {
      ...example3,
      bands: [band(0, 100, [filler]), band(100, 200, [cedant]), band(200, 250, [cedant]), band(250, 400, [upper])],
    }

    expect(towerShapes(tower).map((s) => [s.block.layerName, s.from, s.to])).toEqual([
      ['Retention', 0, 100],
      ['Working XL', 100, 250],
      ['Upper XL', 250, 400],
    ])
  })

  it('leaves out blocks hidden behind another in the same slot', () => {
    const tower: Tower = { ...example3, bands: [band(0, 100, [ly3, block({ layerName: 'Hidden', isPrimary: false })])] }

    expect(towerShapes(tower).map((s) => s.block.layerName)).toEqual(['Xol-Ly3'])
  })
})

describe('layerCaptions', () => {
  const alpha = block({ contractRef: 'A', layerRef: 'L1', layerName: 'Alpha', reinsurer: 'Bay Re', xSpan: [0, 0.5] })
  const beta = block({ ...alpha, contractRef: 'B', layerName: 'Beta', accumulateBasis: 'EVT', xSpan: [0.5, 1] })
  const beside = (...blocks: VerticalBlock[]) => towerShapes({ ...example3, bands: [band(0, 100, blocks)] })

  it('uses the placed risk share once across lines, even at scaled widths', () => {
    const fac = block({ ...alpha, layerType: 'FAC', order: 50, participationShare: 80, cededShare: 33.333, xSpan: [0, 0.1] })
    expect(layerCaptions(beside(fac))).toMatchObject([{ text: 'Alpha, 33.33% of the risk' }])
    const second = block({ ...fac, reinsurer: 'Pine Re', xSpan: [0.1, 0.2] })
    expect(layerCaptions(beside(fac, second))).toMatchObject([{ text: 'Alpha, 33.33% of the risk', x0: 0, x1: 0.2 }])
    expect(layerCaptions(beside({ ...fac, cededShare: 0 }))).toMatchObject([{ text: 'Alpha' }])
  })

  it('omits a disputed share from the caption when two Layers have only a name in common within a Contract', () => {
    const fac = block({ ...alpha, layerName: 'Oak', layerRef: null, layerType: 'FAC', cededShare: 30 })
    const qs = block({ ...fac, layerType: 'QSR', cededShare: 20, xSpan: beta.xSpan })
    const shapes = beside(fac, qs)
    expect(layerCaptions(shapes)).toMatchObject([{ text: 'Oak', x0: 0, x1: 1 }])
    expect(shapes.map(s => s.riskShare?.short)).toEqual(['FAC 30%', 'QS 20%'])
    expect(layerCaptions(beside(fac, { ...qs, cededShare: 30 }))[0].riskShare).toBeUndefined()
  })

  it('takes the quota share from reinsurers and leaves a cedant-only caption alone', () => {
    const line = block({ ...alpha, layerType: 'QSR', cededShare: 50 })
    const cedant = block({ ...line, blockKind: 'cedant', isRetention: true, reinsurer: null, cededShare: 0, xSpan: [0.5, 1] })
    expect(layerCaptions(beside(cedant, line))).toMatchObject([{ text: 'Alpha, 50% of the risk', x1: 0.5 }])
    expect(layerCaptions(beside(cedant))).toMatchObject([{ text: 'Alpha' }])
  })

  it('keeps all captions unchanged with surplus anywhere in the tower', () => {
    const surplus = block({ ...alpha, contractRef: 'S', layerType: 'SPL', layerName: 'Cove' })
    const lines = [block({ ...alpha, layerType: 'FAC' }), block({ ...beta, layerType: 'QSR' })]
    expect(layerCaptions(beside(...lines, surplus)).map(c => c.text))
      .toEqual(['Alpha', 'Beta', 'Cove, limits 0 to 100'])
  })

  it('keeps each Contract’s name, terms and span for side-by-side Layers sharing a reference', () => {
    expect(layerCaptions(beside(alpha, beta))).toMatchObject([
      { text: 'Alpha, 100 xs 0 per claim', x0: 0, x1: 0.5 },
      { text: 'Beta, 100 xs 0 per event', x0: 0.5, x1: 1 },
    ])
  })

  it('captions stacked Layers sharing a reference at their own heights', () => {
    const shapes = towerShapes({ ...example3, bands: [
      band(100, 200, [block({ ...alpha, lowerLimit: 100, upperLimit: 200, xSpan: [0, 1] })]),
      band(200, 300, [block({ ...beta, lowerLimit: 200, upperLimit: 300, xSpan: [0, 1] })]),
    ] })
    expect(layerCaptions(shapes)).toMatchObject([
      { text: 'Alpha, 100 xs 100 per claim', to: 200 },
      { text: 'Beta, 100 xs 200 per event', to: 300 },
    ])
  })

  it('keeps a cedant-only caption beside another Contract’s Layer with the same reference', () => {
    const cedant = block({ ...beta, blockKind: 'cedant', isRetention: true, reinsurer: null })
    expect(layerCaptions(beside(alpha, cedant))).toMatchObject([
      { text: 'Alpha, 100 xs 0 per claim' },
      { text: 'Beta, 100 xs 0 per event' },
    ])
  })

  it('scopes the fallback Layer name to its Contract', () => {
    const unnamedRef = { ...alpha, layerRef: null }
    expect(layerCaptions(beside(unnamedRef, { ...unnamedRef, contractRef: 'B', xSpan: beta.xSpan })))
      .toMatchObject([{ x0: 0, x1: 0.5 }, { x0: 0.5, x1: 1 }])
  })

  it('spans several reinsurers on one Layer with one caption', () => {
    const second = { ...alpha, reinsurer: 'Pine Re', xSpan: beta.xSpan }
    expect(layerCaptions(beside(alpha, second))).toMatchObject([{ text: 'Alpha, 100 xs 0 per claim', x0: 0, x1: 1 }])
  })

  it('keeps each recovery view on its own Contract’s caption', () => {
    const first: LayerView = {
      contractRef: 'A', layerRef: 'L1', inuringStage: 1, input: 80, paid: 40, paidForRisk: 40,
      absorbedByAad: 0, blockedByLimit: 0, aboveLimit: 0,
      after: { limitLeft: 60, aadLeft: 0, reinstatementsUsed: 0 },
    }
    const second = { ...first, contractRef: 'B', inuringStage: 2 }
    const captions = layerCaptions(beside(alpha, beta), b => b.contractRef === 'A' ? first : second)
    expect(captions).toMatchObject([
      { text: 'Alpha, 100 xs 0 per claim', recovery: first },
      { text: 'Beta, 100 xs 0 per event', recovery: second },
    ])
  })

  it('keeps a partly placed Layer caption over its reinsurer blocks', () => {
    const layer = { layerName: 'Cat XL 2', layerRef: 'C2', contractRef: 'C1', lowerLimit: 20, upperLimit: 50, accumulateBasis: 'EVT' }
    const lines = [
      block({ ...layer, blockKind: 'line', reinsurer: 'Harbour Re', xSpan: [0, 0.35] }),
      block({ ...layer, blockKind: 'otherReinsurers', xSpan: [0.35, 0.85] }),
      block({ ...layer, blockKind: 'cedant', isRetention: true, xSpan: [0.85, 1] }),
    ]
    const tower: Tower = { towerNo: 1, towerName: 'T', unlimitedBands: [], bands: [band(20, 50, lines)] }

    expect(layerCaptions(towerShapes(tower))).toMatchObject([
      { text: 'Cat XL 2, 30 xs 20 per event', x0: 0, x1: 0.85, to: 50 },
    ])
  })

  it('captions a Layer drawn entirely as cedant and skips retention fillers', () => {
    const cedant = block({ ...ly3, blockKind: 'cedant', contractRef: 'C1', order: null, isRetention: true })
    const filler = { ...retention([0, 1]), blockKind: 'cedant' as const }
    const tower: Tower = { ...example3, bands: [band(0, 400, [filler]), band(400, 500, [cedant])] }

    expect(layerCaptions(towerShapes(tower))).toMatchObject([
      { text: 'Xol-Ly3, 100 xs 400 per claim', x0: 0, x1: 1, to: 500 },
    ])
  })

  it('adds nothing for a layer drawn as a single block', () => {
    expect(layerCaptions(towerShapes(example3))).toEqual([])
  })
})

describe('blockLines', () => {
  it('describes an excess layer the way the slip does', () => {
    expect(blockLines(block({ ...ly1, accumulateBasis: 'EVT' }))).toEqual(['Xol-Ly1 (L1)', '150 xs 250 per event', 'Placed at 60%'])
    expect(blockLines(block({ ...ly3 }))).toEqual(['Xol-Ly3 (L3)', '100 xs 400 per claim'])
  })

  it('adds the annual aggregate deductible to the terms', () => {
    expect(blockLines(block({ ...ly1, aad: 80 }))[1]).toBe('150 xs 250 xs 80 per claim')
  })

  it.each(['QSR', 'FAC'])('only gives a %s risk share with a shape from a tower without surplus', layerType => {
    const strip = block({ layerType, layerName: 'Oak', layerRef: 'A', participationShare: 60, order: 50, cededShare: 30 })
    const surplus = block({ layerType: 'SPL', layerName: 'Birch' })
    const shape = (...others: VerticalBlock[]) =>
      towerShapes({ ...example3, bands: [band(0, 100, [strip, ...others])] })[0]
    const original = ['Oak (A)', '60%', 'Placed at 30%']
    expect(blockLines(shape())).toEqual(['Oak (A)', '30% of the risk'])
    expect(blockLines(shape(surplus))).toEqual(original)
    expect(blockLines(strip)).toEqual(original)
  })

  it('shows how much of a quota share is placed', () => {
    expect(blockLines(qs)).toEqual(['Cont-QS1 (QS)', 'Placed at 80%'])
    expect(blockLines(block({ ...qs, participationShare: 50, cededShare: 90 }))).toEqual(['Cont-QS1 (QS)', '50%', 'Placed at 90%'])
  })

  it('gives surplus its limits and facultative its share', () => {
    expect(blockLines(block({ layerName: 'Cont-SP1', layerRef: 'S1', layerType: 'SPL', lowerLimit: 400, upperLimit: 550, participationShare: 15 }))).toEqual([
      'Cont-SP1 (S1)', 'limits 400 to 550', '15%',
    ])
    expect(blockLines(block({ layerName: 'Cont-Fac1', layerRef: 'F1', layerType: 'FAC', upperLimit: null, participationShare: 20, cededShare: 20 }))).toEqual([
      'Cont-Fac1 (F1)', '20%',
    ])
  })

  it('names the reinsurer on a line of the panel', () => {
    expect(blockLines(block({ ...ly3, reinsurer: 'Meridian Re', share: 25 }))).toEqual(['Meridian Re', '25%'])
  })

  it('states the retained share', () => {
    expect(blockLines(block({ ...retention([0.76, 1]), share: 24 }))).toEqual(['Retention 24%'])
    expect(blockLines(block({ ...retention([0, 1]), share: 100 }))).toEqual(['Retention'])
  })
})

describe('formatAmount', () => {
  it('shortens large amounts and keeps small ones exact', () => {
    expect([250, 1500, 10_000, 2_500_000, 100_000_000, 1_250_000_000].map(formatAmount)).toEqual([
      '250', '1.5K', '10K', '2.5M', '100M', '1.25B',
    ])
  })
})

it('keys a layer by contract and reference, using its name when the reference is missing', () => {
  const key = layerKey({ contractRef: 'Oak', layerRef: 'L1' })
  expect(layerKey({ contractRef: 'Elm', layerRef: 'L1' })).not.toBe(key)
  expect(layerKey({ contractRef: 'Oak', layerName: 'L1' })).toBe(key)
})
