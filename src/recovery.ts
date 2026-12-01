import type { LayerView, RecoveryStory } from './types.js'

export const recoveryLayerKey = (layer: { contractRef: string | null; layerRef: string | null }) =>
  JSON.stringify([layer.contractRef, layer.layerRef])

/** Selects the latest occurrence per Layer for a Risk and sums its steps. */
export function layerViews(
  story: RecoveryStory,
  { riskId, untilStep = Infinity }: { riskId: string; untilStep?: number },
): LayerView[] {
  const steps = story.steps.filter((step) => step.step <= untilStep)
  const storyLayers = new Map(story.layers?.map((layer) => [recoveryLayerKey(layer), layer]))
  const layers = new Map<string, { occurrenceKey: string; view: LayerView; byLine?: Map<string, number> }>()
  for (const step of steps) {
    if (step.riskId !== riskId) continue
    const { contractRef, layerRef, inuringStage, occurrenceKey, after } = step
    const key = recoveryLayerKey(step)
    const storyLayer = storyLayers.get(key)
    layers.set(key, {
      occurrenceKey,
      view: {
        contractRef, layerRef, inuringStage, after, input: 0,
        absorbedByAad: 0, paid: 0, blockedByLimit: 0, aboveLimit: 0, paidForRisk: 0,
        ...(storyLayer && { aggregateLimit: storyLayer.aggregateLimit }),
        ...(storyLayer?.aad !== undefined && { aad: storyLayer.aad }),
        ...(storyLayer?.reinstatements !== undefined && { reinstatements: storyLayer.reinstatements }),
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
    if (step.ourShare !== undefined) view.ourShare = (view.ourShare ?? 0) + step.ourShare
    if (step.byLine) {
      const byLine = layer.byLine ??= new Map()
      for (const { reinsurer, amount } of step.byLine) {
        byLine.set(reinsurer, (byLine.get(reinsurer) ?? 0) + amount)
      }
    }
    view.blockedByLimit += step.blockedByLimit
    view.aboveLimit += step.aboveLimit
    if (step.riskId === riskId) view.paidForRisk += step.paid
  }

  return Array.from(layers.values(), ({ view, byLine }) => {
    if (byLine) view.byLine = Array.from(byLine, ([reinsurer, amount]) => ({ reinsurer, amount }))
    return view
  })
}
