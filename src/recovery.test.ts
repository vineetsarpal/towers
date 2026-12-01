import { describe, expect, it } from 'vitest'
import { layerViews } from './index.js'
import type { RecoveryStory, StoryStep } from './index.js'

const opening = { limitLeft: 200, aadLeft: 10, reinstatementsUsed: 0 }
const afterFirst = { limitLeft: 190, aadLeft: 0, reinstatementsUsed: 0 }
const afterSecond = { limitLeft: 160, aadLeft: 0, reinstatementsUsed: 1 }

const first: StoryStep = {
  step: 1,
  lossId: 'river-1',
  claimId: null,
  eventId: 'river',
  riskId: 'A',
  date: '2026-02-01',
  inuringStage: 2,
  contractRef: 'River XL',
  layerRef: 'L1',
  basis: 'EVT',
  occurrenceKey: 'EVT:river',
  input: { before: 0, after: 40 },
  belowAttachment: 20,
  absorbedByAad: 10,
  paid: 10,
  blockedByLimit: 0,
  aboveLimit: 0,
  notCovered: 0,
  outsideCession: 0,
  blockedBy: null,
  ceded: 10,
  retained: 0,
  reinstatementPremium: 0,
  before: opening,
  after: afterFirst,
}

const second: StoryStep = {
  ...first,
  step: 2,
  lossId: 'river-2',
  riskId: 'B',
  date: '2026-02-02',
  input: { before: 40, after: 100 },
  belowAttachment: 0,
  absorbedByAad: 0,
  paid: 30,
  blockedByLimit: 20,
  aboveLimit: 10,
  blockedBy: 'event',
  ceded: 30,
  before: afterFirst,
  after: afterSecond,
}

const story: RecoveryStory = {
  stages: [{ inuringStage: 2, rank: 20, label: 'Event XL' }],
  steps: [first, second],
  events: [{ key: 'river', gross: 100, stages: [{ inuringStage: 2, ceded: 40 }], netRetained: 60 }],
}

describe('layerViews', () => {
  it('copies the aggregate limit and reinstatement count by Contract and Layer reference', () => {
    const updated = {
      ...story,
      layers: [
        { contractRef: 'River XL', layerRef: 'L1', aggregateLimit: 200, aad: 10, reinstatements: 2 },
        { contractRef: 'Overflow XL', layerRef: 'L1', aggregateLimit: 500, reinstatements: 3 },
        { contractRef: 'River XL', layerRef: 'L2', aggregateLimit: null, reinstatements: 0 },
      ],
      steps: [...story.steps, { ...first, step: 3, layerRef: 'L2' }],
    }

    expect(layerViews(updated, { riskId: 'A' })).toMatchObject([
      { aggregateLimit: 200, aad: 10, reinstatements: 2, after: afterSecond },
      { aggregateLimit: null, reinstatements: 0 },
    ])
    expect(layerViews(updated, { riskId: 'A', untilStep: 1 })).toMatchObject([
      { aggregateLimit: 200, reinstatements: 2, after: afterFirst },
    ])
    expect(layerViews(story, { riskId: 'A' })[0]).not.toHaveProperty('aggregateLimit')
    expect(layerViews(story, { riskId: 'A' })[0]).not.toHaveProperty('reinstatements')
  })

  it('shows whole-event amounts with each Risk’s own payment', () => {
    const occurrence = {
      contractRef: 'River XL', layerRef: 'L1', inuringStage: 2, input: 100,
      absorbedByAad: 10, paid: 40, blockedByLimit: 20, aboveLimit: 10, after: afterSecond,
    }

    expect(layerViews(story, { riskId: 'A' })).toEqual([{ ...occurrence, paidForRisk: 10 }])
    expect(layerViews(story, { riskId: 'B' })).toEqual([{ ...occurrence, paidForRisk: 30 }])
  })

  it('sums Our share for the same occurrence and cutoff as paid', () => {
    const updated = {
      ...story,
      steps: [
        { ...first, ceded: null, retained: null, ourShare: 2.5 },
        { ...second, ceded: null, retained: null, ourShare: 7.5 },
        { ...second, step: 3, occurrenceKey: 'EVT:creek', ceded: null, retained: null, ourShare: 0 },
      ],
    }

    expect(layerViews(updated, { riskId: 'A' })).toMatchObject([{ paid: 40, ourShare: 10 }])
    expect(layerViews(updated, { riskId: 'A', untilStep: 1 })).toMatchObject([{ paid: 10, ourShare: 2.5 }])
    expect(layerViews(updated, { riskId: 'B' })).toMatchObject([{ paid: 30, ourShare: 0 }])
  })

  it('sums Lines by reinsurer over the occurrence through the cutoff', () => {
    const firstLines = [{ reinsurer: 'Maple Re', amount: 4 }, { reinsurer: 'Pine Re', amount: 6 }]
    const updated = {
      ...story,
      steps: [
        { ...first, byLine: firstLines },
        { ...second, byLine: [
          { reinsurer: 'Maple Re', amount: 12 },
          { reinsurer: 'Pine Re', amount: 5 },
          { reinsurer: 'Pine Re', amount: 13 },
        ] },
        { ...first, step: 3, riskId: 'B', occurrenceKey: 'EVT:creek', byLine: [] },
      ],
    }

    expect(layerViews(updated, { riskId: 'A' })).toMatchObject([{ paid: 40, byLine: [
      { reinsurer: 'Maple Re', amount: 16 }, { reinsurer: 'Pine Re', amount: 24 },
    ] }])
    expect(layerViews(updated, { riskId: 'A', untilStep: 1 })).toMatchObject([{ paid: 10, byLine: firstLines }])
    expect(layerViews(updated, { riskId: 'B' })).toMatchObject([{ paid: 10, byLine: [] }])
    expect(layerViews(story, { riskId: 'A' })[0]).not.toHaveProperty('byLine')
  })
})

it('includes the cutoff step and omits Layers the Risk has not reached', () => {
  expect(layerViews(story, { riskId: 'A', untilStep: 1 })).toEqual([{
    contractRef: 'River XL', layerRef: 'L1', inuringStage: 2, input: 40,
    absorbedByAad: 10, paid: 10, blockedByLimit: 0, aboveLimit: 0, paidForRisk: 10, after: afterFirst,
  }])
  expect(layerViews(story, { riskId: 'B', untilStep: 1 })).toEqual([])
  expect(layerViews(story, { riskId: 'C' })).toEqual([])
})

it('keeps occurrence totals separate from the latest Layer position', () => {
  const latestPosition = { limitLeft: 152, aadLeft: 0, reinstatementsUsed: 1 }
  const laterEvent: StoryStep = {
    ...first, step: 3, lossId: 'creek-1', eventId: 'creek', occurrenceKey: 'EVT:creek',
    input: { before: 0, after: 30 }, absorbedByAad: 0, paid: 10, ceded: 10,
    before: afterSecond, after: { ...latestPosition, limitLeft: 150 },
  }
  const reduction: StoryStep = {
    ...laterEvent, step: 4, lossId: 'creek-2', claimId: 'claim-1',
    input: { before: 30, after: 28 }, belowAttachment: 0, paid: -2, ceded: -2,
    before: laterEvent.after, after: latestPosition,
  }
  const otherContract: StoryStep = { ...first, step: 5, contractRef: 'Overflow XL' }
  const updated = { ...story, steps: [...story.steps, laterEvent, reduction, otherContract] }

  expect(layerViews(updated, { riskId: 'A' })).toEqual([
    {
      contractRef: 'River XL', layerRef: 'L1', inuringStage: 2, input: 28,
      absorbedByAad: 0, paid: 8, blockedByLimit: 0, aboveLimit: 0, paidForRisk: 8, after: latestPosition,
    },
    {
      contractRef: 'Overflow XL', layerRef: 'L1', inuringStage: 2, input: 40,
      absorbedByAad: 10, paid: 10, blockedByLimit: 0, aboveLimit: 0, paidForRisk: 10, after: afterFirst,
    },
  ])
  expect(layerViews(updated, { riskId: 'B' })).toEqual([{
    contractRef: 'River XL', layerRef: 'L1', inuringStage: 2, input: 100,
    absorbedByAad: 10, paid: 40, blockedByLimit: 20, aboveLimit: 10, paidForRisk: 30, after: latestPosition,
  }])
})
