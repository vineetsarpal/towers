type Layer = { contractRef: string | null; layerRef?: string | null; layerName?: string | null }

export const layerReference = (layer: Layer) =>
  layer.layerRef || layer.layerName || 'unknown'

export const layerKey = (layer: Layer) =>
  JSON.stringify([layer.contractRef, layerReference(layer)])
