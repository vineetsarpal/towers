import type { VerticalBlock } from './types.js'

type Layer = { contractRef: string | null; layerRef?: string | null; layerName?: string | null }

export const layerReference = (layer: Layer) =>
  layer.layerRef || layer.layerName || 'unknown'

export const layerKey = (layer: Layer) =>
  JSON.stringify([layer.contractRef, layerReference(layer)])

export function sharesLayer(a: VerticalBlock, b: VerticalBlock) {
  return a.contractRef !== b.contractRef &&
    layerReference(a) === layerReference(b) &&
    a.layerType === b.layerType && a.accumulateBasis === b.accumulateBasis &&
    a.lowerLimit === b.lowerLimit && a.upperLimit === b.upperLimit
}
