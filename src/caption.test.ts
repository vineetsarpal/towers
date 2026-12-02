import { expect, it } from 'vitest'
import { stepCaption } from './index.js'
import type { RecoveryStory, StoryStep } from './types.js'

const position = { limitLeft: null, aadLeft: 0, reinstatementsUsed: 0 }
const step: StoryStep = {
  step: 1, lossId: 'one', eventId: null, claimId: null, riskId: 'r1', date: '2026-01-01',
  inuringStage: 1, contractRef: 'C1', layerRef: 'L2', basis: 'RSK', occurrenceKey: 'RSK:one:r1',
  input: { before: 0, after: 0 }, belowAttachment: 0, absorbedByAad: 0, paid: 0,
  blockedByLimit: 0, aboveLimit: 0, notCovered: 0, outsideCession: 0, blockedBy: null,
  ceded: 0, retained: 0, reinstatementPremium: 0, before: position, after: position,
}
const stages = [{ inuringStage: 1, rank: 1, label: 'Per-risk and per-claim XL' }]

it.each<[string, Partial<StoryStep>, string]>([
  ['payment', { paid: 300 }, 'paid 300.'],
  ['AAD absorption', { absorbedByAad: 40 }, '40 absorbed by the AAD.'],
  ['AAD return', { absorbedByAad: -40 }, '40 of AAD given back.'],
  ['annual block', { blockedByLimit: 20, blockedBy: 'annual' }, '20 blocked: annual limit used up.'],
  ['block without a reason', { blockedByLimit: 20 }, '20 blocked: limit used up.'],
  ['float noise', { paid: 1e-12, absorbedByAad: -1e-12, aboveLimit: 1e-12 }, 'no change.'],
  ['event block', { blockedByLimit: 20, blockedBy: 'event' }, '20 blocked: event limit used up.'],
  ['above the limit', { aboveLimit: 50 }, '50 above the limit.'],
  ['outside the period', { notCovered: 50 }, '50 not covered (outside the Contract period).'],
  ['below attachment', { belowAttachment: 50, input: { before: 30, after: 80 } }, 'nothing paid.'],
  ['no change', {}, 'no change.'],
  ['negative Increment', { paid: -50 }, 'released 50.'],
  ['first reinstatement', { after: { ...position, reinstatementsUsed: 1 } }, 'no change. First reinstatement used.'],
  ['several reinstatements', { after: { ...position, reinstatementsUsed: 3 } }, 'no change. Reinstatements 1–3 used.'],
  ['fourth reinstatement', { before: { ...position, reinstatementsUsed: 3 }, after: { ...position, reinstatementsUsed: 4 } }, 'no change. Reinstatement 4 used.'],
  ['released reinstatement and refund', { before: { ...position, reinstatementsUsed: 2 }, after: { ...position, reinstatementsUsed: 1 }, reinstatementPremium: -30 }, 'no change. Second reinstatement released, 30 premium refunded.'],
  ['released range', { before: { ...position, reinstatementsUsed: 3 } }, 'no change. Reinstatements 1–3 released.'],
  ['premium only due', { reinstatementPremium: 45 }, 'no change. Reinstatement premium 45 due.'],
  ['premium only refunded', { reinstatementPremium: -45 }, 'no change. Reinstatement premium 45 refunded.'],
  ['Our share', { paid: -50, ourShare: -10 }, 'released 50. -10 Our share.'],
  ['clause order', { paid: 4, absorbedByAad: 3, blockedByLimit: 2, blockedBy: 'event', aboveLimit: 1, notCovered: 5 }, 'paid 4, 3 absorbed by the AAD, 2 blocked: event limit used up, 1 above the limit, 5 not covered (outside the Contract period).'],
])('describes %s', (_, fields, wording) => {
  expect(stepCaption({ ...step, ...fields }, { stages })).toBe(`Per-risk XL L2 ${wording}`)
})

it.each<[StoryStep['basis'], string]>([
  ['proportional', 'Proportional'],
  ['CLM', 'Per-claim XL'],
  ['RSK', 'Per-risk XL'],
  ['EVT', 'Per-event XL'],
  ['AGR', 'Aggregate XL'],
])('names a %s Step for its Layer kind', (basis, label) => {
  expect(stepCaption({ ...step, basis }, { stages })).toBe(`${label} L2 no change.`)
})

const story: Pick<RecoveryStory, 'stages' | 'layers'> = {
  stages,
  layers: [
    { contractRef: 'Other', layerRef: 'L2', aggregateLimit: 500 },
    { contractRef: 'C1', layerRef: 'L2', aggregateLimit: 1_000, aad: 100, reinstatements: 1 },
  ],
}

it('matches the example verbatim', () => {
  expect(stepCaption({
    ...step, paid: 300, reinstatementPremium: 90,
    before: { ...position, limitLeft: 1_000 },
    after: { ...position, limitLeft: 700, reinstatementsUsed: 1 },
  }, story)).toBe('Per-risk XL L2 paid 300. 700 of 1K annual limit left. First reinstatement used, 90 premium due.')
})

it('describes exhausted annual limit', () => {
  expect(stepCaption({ ...step, paid: 100, after: { ...position, limitLeft: 1e-10 } }, story))
    .toBe('Per-risk XL L2 paid 100. Annual limit exhausted.')
})

it.each([[0, 'AAD used up.'], [60, '60 of 100 AAD left.']])('describes AAD changing to %s', (aadLeft, wording) => {
  expect(stepCaption({ ...step, absorbedByAad: 100 - aadLeft, before: { ...position, aadLeft: 100 }, after: { ...position, aadLeft } }, story))
    .toBe(`Per-risk XL L2 ${100 - aadLeft} absorbed by the AAD. ${wording}`)
})

it('names the Layer kind when the story has no stage labels', () => {
  expect(stepCaption(step, { stages: [] })).toBe('Per-risk XL L2 no change.')
})

it('describes a re-offer and keeps the other sentences', () => {
  expect(stepCaption({
    ...step, paid: 75, blockedByLimit: -75, blockedBy: 'annual', reofferedBy: 'claim-a-cut',
    ourShare: 30, reinstatementPremium: 45,
    before: { ...position, limitLeft: 1_000 },
    after: { ...position, limitLeft: 925, reinstatementsUsed: 1 },
  }, story)).toBe('Per-risk XL L2 paid 75 after claim-a-cut went down. 30 Our share. 925 of 1K annual limit left. First reinstatement used, 45 premium due.')
})
