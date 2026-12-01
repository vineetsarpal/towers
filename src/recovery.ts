import type { LayerView, RecoveryStory } from './types.js'

export const recoveryLayerKey = (layer: { contractRef: string | null; layerRef: string | null }) =>
  JSON.stringify([layer.contractRef, layer.layerRef])

/** Selects the latest occurrence per Layer for a Risk and sums its steps. */
export function layerViews(
  story: RecoveryStory,
  { riskId, untilStep = Infinity }: { riskId: string; untilStep?: number },
): LayerView[] {
  const steps = story.steps.filter((step) => step.step <= untilStep)
  const layers = new Map<string, { occurrenceKey: string; view: LayerView }>()
  for (const step of steps) {
    if (step.riskId !== riskId) continue
    const { contractRef, layerRef, inuringStage, occurrenceKey, after } = step
    layers.set(recoveryLayerKey(step), {
      occurrenceKey,
      view: {
        contractRef, layerRef, inuringStage, after, input: 0,
        absorbedByAad: 0, paid: 0, blockedByLimit: 0, aboveLimit: 0, paidForRisk: 0,
      },
    })
  }

  for (const step of steps) {
    const layer = layers.get(recoveryLayerKey(step))
    if (!layer) continue
    const { view } = layer
    view.after = step.after
    if (step.occurrenceKey !== layer.occurrenceKey) continue
    view.input = step.input.after
    view.absorbedByAad += step.absorbedByAad
    view.paid += step.paid
    view.blockedByLimit += step.blockedByLimit
    view.aboveLimit += step.aboveLimit
    if (step.riskId === riskId) view.paidForRisk += step.paid
  }

  return Array.from(layers.values(), ({ view }) => view)
}
