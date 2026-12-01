import { formatAmount } from './tower.js'
import type { RecoveryStory, StoryStep } from './types.js'

const amount = (value: number) => formatAmount(value, 'grouped')
const ordinals = ['First', 'Second', 'Third']

export function stepCaption(step: StoryStep, story: Pick<RecoveryStory, 'stages' | 'layers'>): string {
  const { before, after, input, inuringStage, contractRef, layerRef, paid, absorbedByAad,
    blockedByLimit, blockedBy, aboveLimit, notCovered, belowAttachment, ourShare,
    reinstatementPremium } = step
  const stage = story.stages.find((stage) => stage.inuringStage === inuringStage)
  const layer = story.layers?.find((layer) => layer.contractRef === contractRef && layer.layerRef === layerRef)
  const clauses: string[] = []

  if (paid > 0) clauses.push(`paid ${amount(paid)}`)
  if (paid < 0) clauses.push(`released ${amount(-paid)}`)
  if (absorbedByAad > 0) clauses.push(`${amount(absorbedByAad)} absorbed by the AAD`)
  if (absorbedByAad < 0) clauses.push(`${amount(-absorbedByAad)} of AAD given back`)
  if (blockedByLimit > 0 && blockedBy) clauses.push(`${amount(blockedByLimit)} blocked: ${blockedBy} limit used up`)
  if (aboveLimit > 0) clauses.push(`${amount(aboveLimit)} above the limit`)
  if (notCovered > 0) clauses.push(`${amount(notCovered)} not covered (outside the Contract period)`)
  if (clauses.length === 0) {
    const stayedBelow = belowAttachment !== 0 && Math.abs(input.before + belowAttachment - input.after) <= 1e-9
    clauses.push(input.before !== input.after && stayedBelow ? 'nothing paid' : 'no change')
  }

  const sentences = [`${stage?.label || `Stage ${inuringStage}`} ${layerRef} ${clauses.join(', ')}.`]
  if (ourShare) sentences.push(`${amount(ourShare)} Our share.`)

  const { aggregateLimit, aad, reinstatements } = layer ?? {}
  if (aggregateLimit && aggregateLimit > 0 && after.limitLeft !== null) {
    sentences.push(after.limitLeft <= 1e-9
      ? 'Annual limit exhausted.'
      : `${amount(after.limitLeft)} of ${amount(aggregateLimit)} annual limit left.`)
  }

  const usedBefore = Math.min(before.reinstatementsUsed, reinstatements ?? Infinity)
  const usedAfter = Math.min(after.reinstatementsUsed, reinstatements ?? Infinity)
  const premium = reinstatementPremium > 0 ? 'due' : 'refunded'
  if (usedBefore !== usedAfter) {
    const first = Math.min(usedBefore, usedAfter) + 1
    const last = Math.max(usedBefore, usedAfter)
    const ordinal = ordinals[first - 1]
    const name = first !== last ? `Reinstatements ${first}–${last}`
      : ordinal ? `${ordinal} reinstatement` : `Reinstatement ${first}`
    const action = usedAfter > usedBefore ? 'used' : 'released'
    const charge = reinstatementPremium ? `, ${amount(Math.abs(reinstatementPremium))} premium ${premium}` : ''
    sentences.push(`${name} ${action}${charge}.`)
  } else if (reinstatementPremium) {
    sentences.push(`Reinstatement premium ${amount(Math.abs(reinstatementPremium))} ${premium}.`)
  }

  if (aad && aad > 0 && before.aadLeft !== after.aadLeft) {
    sentences.push(after.aadLeft <= 1e-9 ? 'AAD used up.' : `${amount(after.aadLeft)} of ${amount(aad)} AAD left.`)
  }

  return sentences.join(' ')
}
