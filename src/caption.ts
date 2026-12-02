import { formatAmount } from './tower.js'
import type { RecoveryStory, StoryStep } from './types.js'

const ordinals = ['First', 'Second', 'Third']
/** Amounts closer to zero than this are treated as zero, so float noise never prints "0". */
const EPSILON = 1e-9
const positive = (value: number) => value > EPSILON
const negative = (value: number) => value < -EPSILON

export function stepCaption(step: StoryStep, story: Pick<RecoveryStory, 'stages' | 'layers'>): string {
  const { before, after, input, inuringStage, contractRef, layerRef, paid, absorbedByAad,
    blockedByLimit, blockedBy, aboveLimit, notCovered, belowAttachment, ourShare,
    reinstatementPremium, reofferedBy } = step
  const stage = story.stages.find((stage) => stage.inuringStage === inuringStage)
  const layer = story.layers?.find((layer) => layer.contractRef === contractRef && layer.layerRef === layerRef)
  const clauses: string[] = []

  if (positive(paid)) clauses.push(`paid ${formatAmount(paid)}`)
  if (negative(paid)) clauses.push(`released ${formatAmount(-paid)}`)
  if (positive(absorbedByAad)) clauses.push(`${formatAmount(absorbedByAad)} absorbed by the AAD`)
  if (negative(absorbedByAad)) clauses.push(`${formatAmount(-absorbedByAad)} of AAD given back`)
  if (positive(blockedByLimit)) clauses.push(`${formatAmount(blockedByLimit)} blocked: ${blockedBy ? `${blockedBy} ` : ''}limit used up`)
  if (positive(aboveLimit)) clauses.push(`${formatAmount(aboveLimit)} above the limit`)
  if (positive(notCovered)) clauses.push(`${formatAmount(notCovered)} not covered (outside the Contract period)`)
  if (clauses.length === 0) {
    // Only the part below the attachment is left, so any input change stayed below it.
    const changed = Math.abs(input.after - input.before) > EPSILON
    clauses.push(changed && Math.abs(belowAttachment) > EPSILON ? 'nothing paid' : 'no change')
  }

  const subject = `${stage?.label || `Stage ${inuringStage}`} ${layerRef}`
  const sentences = [reofferedBy === undefined
    ? `${subject} ${clauses.join(', ')}.`
    : `${subject} paid ${formatAmount(paid)} after ${reofferedBy} went down.`]
  if (ourShare !== undefined && Math.abs(ourShare) > EPSILON) sentences.push(`${formatAmount(ourShare)} Our share.`)

  const { aggregateLimit, aad, reinstatements } = layer ?? {}
  if (aggregateLimit && aggregateLimit > 0 && after.limitLeft !== null) {
    sentences.push(after.limitLeft <= EPSILON
      ? 'Annual limit exhausted.'
      : `${formatAmount(after.limitLeft)} of ${formatAmount(aggregateLimit)} annual limit left.`)
  }

  const usedBefore = Math.min(before.reinstatementsUsed, reinstatements ?? Infinity)
  const usedAfter = Math.min(after.reinstatementsUsed, reinstatements ?? Infinity)
  const hasPremium = Math.abs(reinstatementPremium) > EPSILON
  const premium = reinstatementPremium > 0 ? 'due' : 'refunded'
  if (usedBefore !== usedAfter) {
    const first = Math.min(usedBefore, usedAfter) + 1
    const last = Math.max(usedBefore, usedAfter)
    const ordinal = ordinals[first - 1]
    const name = first !== last ? `Reinstatements ${first}–${last}`
      : ordinal ? `${ordinal} reinstatement` : `Reinstatement ${first}`
    const action = usedAfter > usedBefore ? 'used' : 'released'
    const charge = hasPremium ? `, ${formatAmount(Math.abs(reinstatementPremium))} premium ${premium}` : ''
    sentences.push(`${name} ${action}${charge}.`)
  } else if (hasPremium) {
    sentences.push(`Reinstatement premium ${formatAmount(Math.abs(reinstatementPremium))} ${premium}.`)
  }

  if (aad && aad > 0 && Math.abs(before.aadLeft - after.aadLeft) > EPSILON) {
    sentences.push(after.aadLeft <= EPSILON ? 'AAD used up.' : `${formatAmount(after.aadLeft)} of ${formatAmount(aad)} AAD left.`)
  }

  return sentences.join(' ')
}
